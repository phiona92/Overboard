import type { CopyChange, Face, Print, TokenDef } from '../domain/types.ts';
import { faceKey, parseKeywords } from '../domain/tokens.ts';

/* The parts of Scryfall's card object this app reads. */
export interface SfFace {
  name: string;
  type_line?: string;
  oracle_text?: string;
  power?: string;
  toughness?: string;
  colors?: string[];
  loyalty?: string;
  oracle_id?: string;
  layout?: string;
  image_uris?: Record<string, string>;
  printed_name?: string;
  printed_type_line?: string;
}
export interface SfPart { id: string; component: string; name: string; type_line: string }
export interface SfCard extends SfFace {
  id: string;
  set: string;
  set_type?: string;
  collector_number: string;
  artist?: string;
  layout: string;
  lang?: string;
  digital?: boolean;
  released_at?: string;
  image_status?: string;
  frame?: string;
  card_faces?: SfFace[];
  all_parts?: SfPart[];
}

export interface Anthem { p: number; t: number; sub?: string[]; color?: string; type?: 'artifact'; kw?: string[] }

export interface TokenIndex {
  updated: string;
  tokens: TokenDef[];
  /** Card name → positions in `tokens`. Only the bulk build can fill this completely. */
  sources: Record<string, number[]>;
  /** Cards with a static bonus for your creatures. */
  anthems?: Record<string, Anthem>;
}

const cleanType = (t = '') => t.replace(/\bToken\s+/g, '').replace(/^Token$/, '').trim();

const toFace = (f: SfFace, colors?: string[]): Face => ({
  name: f.name,
  type: cleanType(f.type_line),
  p: f.power ?? null,
  t: f.toughness ?? null,
  text: f.oracle_text ?? '',
  colors: f.colors ?? colors ?? [],
  ...(f.loyalty ? { loyalty: f.loyalty } : {}),
});

const toPrint = (c: SfCard, back = false): Print => ({
  id: c.id, set: c.set, cn: c.collector_number, artist: c.artist ?? '', ...(back ? { back: true } : {}),
  ...(['1993', '1997', '2003'].includes(c.frame ?? '') ? { old: true } : {}),
});

const TWO_SIDED = new Set(['double_faced_token', 'reversible_card', 'transform', 'modal_dfc', 'battle', 'meld']);

export const isTokenCard = (c: SfCard): boolean => {
  if (c.layout === 'art_series' || c.layout === 'front_card') return false;
  if (c.layout === 'token' || c.layout === 'double_faced_token' || c.layout === 'emblem') return true;
  if (c.layout === 'reversible_card') return !!c.card_faces?.some((f) => f.layout === 'token' || /\bToken\b/.test(f.type_line ?? ''));
  return false;
};

/** Printed helper cards (rules reminders, "Card" backs) are not objects on the battlefield. */
const playable = (f: Face) => f.type !== '' && !/^(card|card\b.*)$/i.test(f.type);

/**
 * Two-sided token cards come in two sorts: real transforming tokens (Incubator), kept as one
 * definition with two faces, and two unrelated tokens sharing one piece of cardboard, split apart.
 */
export function tokenDefs(c: SfCard): TokenDef[] {
  const kind = c.layout === 'emblem' || /^Emblem/.test(c.type_line ?? '') ? 'emblem' : 'token';
  const oid = c.oracle_id ? [c.oracle_id] : [];
  const make = (faces: Face[], print: Print, oids: string[]): TokenDef => ({
    key: faceKey(faces), kind: /^Emblem/.test(faces[0].type) ? 'emblem' : kind, faces, prints: [print], oids,
  });
  const cf = c.card_faces;
  if (!cf || cf.length < 2) return playable(toFace(c)) ? [make([toFace(c)], toPrint(c), oid)] : [];
  const faces = cf.map((f) => toFace(f, f.colors ?? []));
  const transforms = cf.some((f) => /\btransform\b/i.test(f.oracle_text ?? ''));
  if (transforms) {
    // Always start on the face that has the transform ability.
    const first = /\btransform\b/i.test(faces[0].text) || !/\btransform\b/i.test(faces[1].text) ? 0 : 1;
    return [make(first ? [faces[1], faces[0]] : faces, toPrint(c, first === 1), oid)];
  }
  const out: TokenDef[] = [];
  faces.forEach((f, i) => {
    if (i > 1 || !playable(f)) return;
    const d = make([f], toPrint(c, i === 1), cf[i].oracle_id ? [cf[i].oracle_id!] : oid);
    if (!out.some((x) => x.key === d.key)) out.push(d);
  });
  return out;
}

/** Any card, as the original of a token copy. */
export function cardDef(c: SfCard): TokenDef {
  const cf = c.card_faces;
  const two = cf && cf.length > 1 && TWO_SIDED.has(c.layout);
  const front = cf?.[0];
  const german = (f?: SfFace) => (c.lang === 'de' && f?.printed_name ? { de: f.printed_name } : {});
  const faces = two
    ? cf.slice(0, 2).map((f) => ({ ...toFace(f), ...german(f) }))
    : [{ ...toFace({
        name: front?.name ?? c.name,
        type_line: front?.type_line ?? c.type_line,
        oracle_text: front?.oracle_text ?? c.oracle_text,
        power: front?.power ?? c.power,
        toughness: front?.toughness ?? c.toughness,
        colors: c.colors ?? front?.colors ?? [],
        loyalty: front?.loyalty ?? c.loyalty,
      }), ...german(front ?? c) }];
  return { key: `card-${c.oracle_id ?? front?.oracle_id ?? c.id}`, kind: 'card', faces, prints: [toPrint(c)], oids: c.oracle_id ? [c.oracle_id] : [] };
}

const COLORS: Record<string, string> = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G', colorless: 'C' };

const singular = (word: string, subtypes: Set<string>) =>
  [word, word.replace(/s$/, ''), word.replace(/ves$/, 'f'), word.replace(/ies$/, 'y'), word.replace(/es$/, ''), word.replace(/men$/, 'man')]
    .find((w) => subtypes.has(w));

/** Static lines such as "Other Elves you control get +1/+1 and have trample." Conditional ones are left to the player. */
export function parseAnthem(text: string, subtypes: Set<string>): Anthem | null {
  for (const line of text.replace(/\([^)]*\)/g, '').split('\n')) {
    const flat = line.trim().replace(/^(.+?) (get|have) /, (_, who: string, verb: string) => `${who.replace(/ you control/g, '')} ${verb} `);
    const m = /^(?:Other |All )?(.+?) (?:get \+(\d+)\/\+(\d+)(?: and have (.+?))?|have (.+?))\.$/i.exec(flat);
    if (!m) continue;
    const kwText = m[4] ?? m[5];
    const kw = kwText ? parseKeywords(kwText.replace(/,? and /g, ', ')) : [];
    if (!m[2] && !kw.length) continue;
    const out: Anthem = { p: Number(m[2] ?? 0), t: Number(m[3] ?? 0), ...(kw.length ? { kw } : {}) };
    const sub: string[] = [];
    let ok = true;
    for (const w of m[1].split(/,\s*|\s+/)) {
      const l = w.toLowerCase();
      if (['creature', 'creatures', 'token', 'tokens', 'and', 'other'].includes(l)) continue;
      if (l === 'artifact') out.type = 'artifact';
      else if (COLORS[l] && !out.color) out.color = COLORS[l];
      else {
        const s = singular(w, subtypes);
        if (s) sub.push(s);
        else ok = false;
      }
    }
    if (!ok || (!sub.length && !/creature/i.test(m[1]))) continue;
    return sub.length ? { ...out, sub } : out;
  }
  return null;
}

/** Collects definitions and merges prints of the same token. */
export class IndexBuilder {
  private at = new Map<string, number>();
  private byPrint = new Map<string, number[]>();
  readonly tokens: TokenDef[] = [];
  readonly sources: Record<string, number[]> = {};
  readonly anthems: Record<string, Anthem> = {};

  constructor(seed?: TokenIndex) {
    if (!seed) return;
    for (const d of seed.tokens) this.add({ ...d, prints: [...d.prints], oids: [...d.oids] });
    Object.assign(this.sources, seed.sources);
    Object.assign(this.anthems, seed.anthems);
  }

  add(d: TokenDef): number {
    let i = this.at.get(d.key);
    if (i === undefined) {
      i = this.tokens.length;
      this.at.set(d.key, i);
      this.tokens.push(d);
    } else {
      const have = this.tokens[i];
      for (const p of d.prints) if (!have.prints.some((x) => x.id === p.id && !!x.back === !!p.back)) have.prints.push(p);
      for (const o of d.oids) if (!have.oids.includes(o)) have.oids.push(o);
    }
    for (const p of d.prints) {
      const list = this.byPrint.get(p.id) ?? [];
      if (!list.includes(i)) this.byPrint.set(p.id, [...list, i]);
    }
    return i;
  }

  addCard(c: SfCard) {
    tokenDefs(c).forEach((d) => this.add(d));
  }

  /** Which tokens a card makes. A shared cardboard token only counts the side the card mentions. */
  resolve(c: SfCard): number[] {
    const text = [c.oracle_text, ...(c.card_faces?.map((f) => f.oracle_text) ?? [])].join('\n').toLowerCase();
    const out = new Set<number>();
    for (const part of c.all_parts ?? []) {
      if (part.component !== 'token' && !/\b(Token|Emblem)\b/.test(part.type_line)) continue;
      if (part.id === c.id) continue;
      const hits = this.byPrint.get(part.id) ?? [];
      const named = hits.filter((i) => text.includes(this.tokens[i].faces[0].name.toLowerCase()));
      (named.length ? named : hits).forEach((i) => out.add(i));
    }
    return [...out];
  }

  addSource(c: SfCard) {
    const ids = this.resolve(c);
    if (!ids.length) return;
    this.sources[c.name] = [...new Set([...(this.sources[c.name] ?? []), ...ids])];
  }

  finish(updated: string): TokenIndex {
    return { updated, tokens: this.tokens, sources: this.sources, anthems: this.anthems };
  }
}

/** "…except it isn't legendary and it's a Zombie in addition": a variant of the original with its own key. */
export function copyVariant(d: TokenDef, ch: CopyChange): TokenDef {
  const add = (ch.addTypes ?? '').trim();
  if (!ch.nonlegendary && !add && !ch.color) return d;
  const faces = d.faces.map((f) => {
    let type = ch.nonlegendary ? f.type.replace(/\bLegendary\s+/, '') : f.type;
    for (const w of add.split(/\s+/).filter(Boolean)) {
      if (type.split(/[\s—]+/).some((x) => x.toLowerCase() === w.toLowerCase())) continue;
      if (/^(artifact|enchantment|creature|land)$/i.test(w)) type = `${w[0].toUpperCase()}${w.slice(1)} ${type}`;
      else type = type.includes('—') ? `${type} ${w}` : `${type} — ${w}`;
    }
    return { ...f, type, colors: ch.color ? [ch.color] : f.colors };
  });
  return { ...d, key: `${d.key}~${ch.nonlegendary ? 'n' : ''}${ch.color ?? ''}${add.toLowerCase().replace(/\s+/g, '.')}`, faces, change: { ...ch, addTypes: add } };
}
