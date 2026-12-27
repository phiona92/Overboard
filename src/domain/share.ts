import { faceOf, imageUrl, parseKeywords, stats } from './tokens.ts';
import type { CopyChange, Game } from './types.ts';

/** What a tile needs to draw itself, independent of the game it came from. */
export interface TileView {
  name: string;
  /** Name on the German printing, if this copies one. */
  de?: string;
  type: string;
  colors: string[];
  text: string;
  img: string | null;
  /** The image has a frame from before 2015. */
  old: boolean;
  count: number;
  /** null for objects without power and toughness. */
  pt: [number, number] | null;
  /** Power and toughness each: raised, unchanged or lowered against the base they came with. */
  mod: [number, number];
  /** What sets it apart from the printed card. */
  origin: { copy: boolean; change?: CopyChange; base: [number, number] | null } | null;
  tapped: boolean;
  sick: boolean;
  phased: boolean;
  counters: [string, number][];
  /** Only what the card itself does not say. */
  kw: string[];
  dmg: number;
}

export function toView(g: Game, id: string): TileView {
  const s = g.stacks.find((x) => x.id === id)!;
  const f = faceOf(g, s);
  const x = stats(g, s);
  const showPt = x.creature || f.p !== null;
  const own = parseKeywords(f.text);
  const { kind, change } = g.defs[s.def];
  return {
    name: f.name, de: f.de, type: f.type, colors: f.colors, text: f.text, img: s.print ? imageUrl(s.print, s.face) : null, old: !!s.print?.old, count: s.count,
    pt: showPt ? [x.p, x.t] : null, mod: [Math.sign(x.p - x.baseP), Math.sign(x.t - x.baseT)],
    origin: kind === 'card' || s.base ? { copy: kind === 'card', change, base: s.base && [s.base.p, s.base.t] } : null,
    tapped: s.tapped, sick: x.creature && s.sick && !x.kw.includes('haste'), phased: s.phased,
    counters: Object.entries(s.counters), kw: x.kw.filter((k) => !own.includes(k)), dmg: s.dmg,
  };
}

const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const pipe = async (b: Uint8Array, s: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Blob([b as BlobPart]).stream().pipeThrough(s as never)).arrayBuffer());

type Row = [string, string, string, string, number, number, number, [number, number], number, [string, number][], string[], number, TileView['origin']];

/** Packs the board into the URL fragment, which never reaches a server. */
export async function encodeBoard(g: Game): Promise<string> {
  const rows: Row[] = g.stacks.map((s) => {
    const v = toView(g, s.id);
    const print = s.print ? `${s.print.id}${(s.face === 1) !== !!s.print.back ? 'b' : ''}${s.print.old ? 'o' : ''}` : '';
    const flags = (v.tapped ? 1 : 0) | (v.sick ? 2 : 0) | (v.phased ? 4 : 0) | (v.pt ? 8 : 0);
    return [v.name, v.type, v.colors.join(''), print, v.count, v.pt?.[0] ?? 0, v.pt?.[1] ?? 0, v.mod, flags, v.counters, v.kw, v.dmg, v.origin];
  });
  const json = new TextEncoder().encode(JSON.stringify([2, Date.now(), rows]));
  return b64(await pipe(json, new CompressionStream('deflate-raw')));
}

export async function decodeBoard(s: string): Promise<{ at: number; tiles: TileView[] }> {
  const json = new TextDecoder().decode(await pipe(unb64(s), new DecompressionStream('deflate-raw')));
  const [v, at, rows] = JSON.parse(json) as [number, number, Row[]];
  if (v !== 2) throw new Error('version');
  return {
    at,
    tiles: rows.map(([name, type, colors, print, count, p, t, mod, flags, counters, kw, dmg, origin]) => ({
      name, type, colors: [...colors], text: '', count, mod, counters, kw, dmg, origin,
      img: /^[0-9a-f-]{36}b?o?$/.test(print) ? imageUrl({ id: print.slice(0, 36), set: '', cn: '', artist: '' }, print[36] === 'b' ? 1 : 0) : null, old: print.slice(36).includes('o'),
      pt: flags & 8 ? [p, t] : null, tapped: !!(flags & 1), sick: !!(flags & 2), phased: !!(flags & 4),
    })),
  };
}
