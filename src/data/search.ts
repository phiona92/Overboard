import { parseKeywords } from '../domain/tokens.ts';
import type { TokenDef } from '../domain/types.ts';
import { ALSO, BASIC, germanName } from './german.ts';
import type { German } from './german.ts';

export const norm = (s: string) => s.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** Enough to find "Frösche" and "Schätze": their stem starts the singular once accents are gone. */
const stem = (w: string) => (w.length > 4 ? w.replace(/(en|er|e|n|s)$/, '') : w);

/** At most one letter wrong, missing, extra or swapped. */
function near(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i)
    || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

const COLOR_WORDS: Record<string, string> = { W: 'weiss white', U: 'blau blue', B: 'schwarz black', R: 'rot red', G: 'grun green' };
const KW: Record<string, string> = {
  flying: 'fliegend', 'first strike': 'erstschlag', 'double strike': 'doppelschlag', deathtouch: 'todesberuhrung', haste: 'eile', hexproof: 'fluchsicher', indestructible: 'unzerstorbar',
  lifelink: 'lebensverknupfung', menace: 'bedrohlich', reach: 'reichweite', trample: 'trampelschaden', vigilance: 'wachsamkeit', defender: 'verteidiger',
};

interface Row { names: string[]; types: string; pts: string[]; kw: string; colors: string; text: string }
let rows: { of: TokenDef[]; de: German | null; list: Row[] } | null = null;

function rowsFor(tokens: TokenDef[], de: German | null): Row[] {
  if (rows?.of === tokens && rows.de === de) return rows.list;
  const g = de ?? BASIC;
  const list = tokens.map((d): Row => {
    const f = d.faces;
    const subs = f.flatMap((x) => (x.type.split(' — ')[1] ?? '').split(' ')).map((w) => `${g.types[w] ?? ''} ${ALSO[w] ?? ''}`);
    return {
      names: [...new Set(f.flatMap((x) => [norm(germanName(g, x.name)), norm(x.name)]))],
      types: ` ${norm([...f.map((x) => x.type), ...subs].join(' '))}`,
      pts: f.flatMap((x) => (x.p === null ? [] : [`${x.p}/${x.t}`.toLowerCase()])),
      kw: f.flatMap((x) => parseKeywords(x.text)).map((k) => `${k} ${KW[k] ?? ''}`).join(' '),
      colors: ` ${f.flatMap((x) => x.colors).map((c) => COLOR_WORDS[c]).join(' ') || 'farblos colorless'}`,
      text: norm(f.map((x) => x.text).join('\n')),
    };
  });
  rows = { of: tokens, de, list };
  return list;
}

/** Name, type, "2/2", colour, keyword and rules text in any order, in German and English. Only if nothing fits is a typing mistake allowed. */
export function searchTokens(tokens: TokenDef[], q: string, de: German | null = null, limit = 60, lax = false): TokenDef[] {
  const words = norm(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const scored: [number, TokenDef][] = [];
  rowsFor(tokens, de).forEach((x, i) => {
    let score = Math.min(tokens[i].prints.length, 40) / 50;
    for (const word of words) {
      const w = stem(word);
      let best = 0;
      for (const n of x.names) {
        if (n === word || n === w) best = Math.max(best, 12);
        else if (n.startsWith(w)) best = Math.max(best, 7);
        else if (n.includes(` ${w}`) || n.includes(`-${w}`)) best = Math.max(best, 5);
        else if (w.length > 2 && n.includes(w)) best = Math.max(best, 4);
      }
      if (x.pts.includes(word)) best = Math.max(best, 5);
      if (x.types.includes(` ${w}`)) best = Math.max(best, 3.5);
      if (w.length > 2 && (x.kw.includes(w) || x.colors.includes(` ${w}`))) best = Math.max(best, 3);
      if (w.length > 2 && x.text.includes(w)) best = Math.max(best, 0.6);
      if (!best && lax && word.length > 3 && x.names.some((n) => near(word, n) || near(word, n.slice(0, word.length)))) best = 2;
      if (!best) return;
      score += best;
    }
    if (x.names.includes(words.join(' '))) score += 10;
    scored.push([score, tokens[i]]);
  });
  const hits = scored.sort((a, b) => b[0] - a[0]).slice(0, limit).map((s) => s[1]);
  return hits.length || lax ? hits : searchTokens(tokens, q, de, limit, true);
}

/** English card names whose English or German name fits. */
export function searchNames(names: string[], q: string, de: German | null = null, limit = 25): string[] {
  const w = norm(q).trim();
  if (w.length < 2) return [];
  const rank = (s: string) => (s.startsWith(w) ? 0 : s.includes(` ${w}`) || s.includes(`-${w}`) ? 1 : s.includes(w) ? 2 : 9);
  return names
    .map((n): [number, string] => [Math.min(rank(norm(n)), de?.names[n] ? rank(norm(de.names[n])) : 9), n])
    .filter(([r]) => r < 9)
    .sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1]))
    .slice(0, limit)
    .map(([, n]) => n);
}
