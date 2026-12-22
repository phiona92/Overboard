import type { Effect, Face, Filter, Game, Print, Stack } from './types.ts';
import { MINUS, PLUS } from './types.ts';

export const KEYWORDS = [
  'flying', 'first strike', 'double strike', 'deathtouch', 'haste', 'hexproof', 'indestructible',
  'lifelink', 'menace', 'reach', 'trample', 'vigilance', 'defender', 'shroud', 'infect', 'wither',
  'prowess', 'changeling', 'decayed', 'flash', 'fear', 'intimidate', 'shadow', 'skulk', 'horsemanship',
  'banding', 'myriad', 'persist', 'undying', 'exalted', 'unblockable',
] as const;

/** Keywords offered in pickers; these also exist as keyword counters or common grants. */
export const COMMON_KEYWORDS = [
  'flying', 'first strike', 'double strike', 'deathtouch', 'haste', 'hexproof', 'indestructible',
  'lifelink', 'menace', 'reach', 'trample', 'vigilance',
];

const KNOWN = new Set<string>(KEYWORDS);

/** Only keywords the token itself has: "creatures you control have haste" must not match. */
export function parseKeywords(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split('\n')) {
    const bare = line.replace(/\([^)]*\)/g, '').trim().toLowerCase();
    if (/^(this (creature|token|artifact)|it) can't be blocked\.?$/.test(bare)) out.push('unblockable');
    for (const part of bare.split(/[,;]/)) {
      const word = part.trim().replace(/\.$/, '');
      if (KNOWN.has(word)) out.push(word);
      else if (/^(ward|toxic|protection from|annihilator|afflict)\b/.test(word)) out.push(word);
    }
  }
  return [...new Set(out)];
}

/** Stable across bulk and API builds, so saved games keep matching after an index update. */
export function hash(s: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

export function faceKey(faces: Face[]): string {
  return hash(
    faces
      .map((f) =>
        [f.name, f.type, f.p, f.t, [...f.colors].sort().join(''), f.text.replace(/\([^)]*\)/g, '').replace(/\bthis (token|artifact|creature|permanent|enchantment)\b/gi, 'this').replace(/\s+/g, ' ').trim()]
          .join('|')
          .toLowerCase(),
      )
      .join('//'),
  );
}

export function imageUrl(print: Print, face = 0, size: 'thumb' | 'grid' | 'display' = 'grid'): string {
  const back = (face === 1) !== !!print.back;
  return `https://cards.scryfall.io/${size}/${back ? 'back' : 'front'}/${print.id[0]}/${print.id[1]}/${print.id}.webp`;
}

export const faceOf = (g: Pick<Game, 'defs'>, s: Pick<Stack, 'def' | 'face'>): Face => {
  const d = g.defs[s.def];
  return d.faces[s.face] ?? d.faces[0];
};

const hasType = (type: string, word: string) => type.toLowerCase().split(/[\s—/-]+/).includes(word.toLowerCase());

export function isCreature(g: Pick<Game, 'defs'>, s: Stack): boolean {
  return s.animated || s.base !== null || hasType(faceOf(g, s).type, 'creature');
}

export function matches(face: Face, creature: boolean, f: Filter, kw: string[] = []): boolean {
  if (f.type === 'creature' && !creature) return false;
  if (f.type && f.type !== 'creature' && !hasType(face.type, f.type)) return false;
  if (f.sub?.length) {
    const changeling = creature && (kw.includes('changeling') || parseKeywords(face.text).includes('changeling'));
    if (!changeling && !f.sub.some((s) => hasType(face.type, s))) return false;
  }
  if (f.color && (f.color === 'C' ? face.colors.length > 0 : !face.colors.includes(f.color))) return false;
  return true;
}

export function countOf(g: Game, what: 'creature' | 'artifact'): number {
  return g.stacks.reduce((n, s) => {
    if (s.phased) return n;
    const yes = what === 'creature' ? isCreature(g, s) : hasType(faceOf(g, s).type, 'artifact');
    return yes ? n + s.count : n;
  }, g.offboard[what]);
}

/** Tokens whose own text scales, such as Karn's Constructs or Voice of Resurgence's Elemental. */
export function selfScaling(text: string): { what: 'creature' | 'artifact'; mode: 'bonus' | 'base' } | null {
  const x = text.toLowerCase();
  if (/gets \+1\/\+1 for each artifact you control/.test(x)) return { what: 'artifact', mode: 'bonus' };
  if (/gets \+1\/\+1 for each creature you control/.test(x)) return { what: 'creature', mode: 'bonus' };
  if (/power and toughness are each equal to the number of creatures you control/.test(x)) return { what: 'creature', mode: 'base' };
  if (/power and toughness are each equal to the number of artifacts you control/.test(x)) return { what: 'artifact', mode: 'base' };
  return null;
}

export interface Stats {
  creature: boolean;
  p: number;
  t: number;
  baseP: number;
  baseT: number;
  kw: string[];
}

const anthems = (g: Game) => g.effects.filter((e): e is Effect => e.on && e.kind === 'anthem');

/** Applies the layers: base P/T, then counters, temporary changes and anthems. */
export function stats(g: Game, s: Stack): Stats {
  const face = faceOf(g, s);
  const creature = isCreature(g, s);
  const kw = new Set([...parseKeywords(face.text), ...s.kw, ...s.tkw]);
  for (const c of Object.keys(s.counters)) if (KNOWN.has(c)) kw.add(c);
  let baseP = s.base?.p ?? (parseInt(face.p ?? '0', 10) || 0);
  let baseT = s.base?.t ?? (parseInt(face.t ?? '0', 10) || 0);
  let p = 0, t = 0;
  const scale = selfScaling(face.text);
  if (scale) {
    const n = countOf(g, scale.what);
    if (scale.mode === 'bonus') { p += n; t += n; }
    else if (!s.base) { baseP = n; baseT = n; }
  }
  const c = (s.counters[PLUS] ?? 0) - (s.counters[MINUS] ?? 0);
  p += baseP + c + s.tp;
  t += baseT + c + s.tt;
  if (creature) {
    for (const e of anthems(g)) {
      if (!matches(face, true, e.filter, [...kw])) continue;
      p += (e.p ?? 0) * e.copies;
      t += (e.t ?? 0) * e.copies;
      e.kw?.forEach((k) => kw.add(k));
    }
  }
  return { creature, p, t, baseP, baseT, kw: [...kw] };
}

export type Doom = 'toughness' | 'damage' | null;

export function doomed(g: Game, s: Stack): Doom {
  if (s.phased) return null;
  const x = stats(g, s);
  if (!x.creature) return null;
  if (x.t <= 0) return 'toughness';
  if (s.dmg >= x.t && s.dmg > 0 && !x.kw.includes('indestructible')) return 'damage';
  return null;
}

export function canAttack(g: Game, s: Stack): boolean {
  const x = stats(g, s);
  return x.creature && !s.tapped && !s.phased && !x.kw.includes('defender') && (!s.sick || x.kw.includes('haste'));
}

export function combatDamage(g: Game, s: Stack): number {
  const x = stats(g, s);
  return Math.max(0, x.p) * (x.kw.includes('double strike') ? 2 : 1);
}

export const attackPotential = (g: Game) =>
  g.stacks.reduce((n, s) => (canAttack(g, s) ? n + combatDamage(g, s) * s.count : n), 0);

/** Non-creature tokens live as chips in the bottom strip, unless they carry state worth seeing. */
export function isResource(g: Game, s: Stack): boolean {
  return !isCreature(g, s) && Object.keys(s.counters).length === 0 && !hasType(faceOf(g, s).type, 'vehicle') && g.defs[s.def].kind !== 'card';
}

/** Names of legends present more than once (CR 704.5j). */
export function legendClash(g: Game): Set<string> {
  const n = new Map<string, number>();
  for (const s of g.stacks) {
    const f = faceOf(g, s);
    if (!s.phased && hasType(f.type, 'legendary')) n.set(f.name, (n.get(f.name) ?? 0) + s.count);
  }
  return new Set([...n].filter(([, c]) => c > 1).map(([k]) => k));
}
