import { create } from 'zustand';
import { presetsFor } from '../domain/presets.ts';
import type { Preset } from '../domain/presets.ts';
import type { Print, TokenDef } from '../domain/types.ts';
import type { Anthem, TokenIndex } from './convert.ts';
import { IndexBuilder } from './convert.ts';
import { fetchTokens } from './scryfall.ts';
import { seed, seedToken } from './seed.ts';
import { parseKeywords } from '../domain/tokens.ts';

/* A single IndexedDB record is enough for the refreshed index. */
const db = (): Promise<IDBDatabase> =>
  new Promise((ok, no) => {
    const r = indexedDB.open('token-board', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
const idb = async <T,>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const d = await db();
  return new Promise((ok, no) => {
    const r = fn(d.transaction('kv', mode).objectStore('kv'));
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
};

interface Library {
  tokens: TokenDef[];
  sources: Record<string, number[]>;
  anthems: Record<string, Anthem>;
  updated: string | null;
  loading: { done: number; total: number } | null;
  failed: boolean;
}

export const useLibrary = create<Library>(() => ({ tokens: seed, sources: {}, anthems: {}, updated: null, loading: null, failed: false }));

const apply = (i: TokenIndex) => useLibrary.setState({ tokens: i.tokens, sources: i.sources, anthems: i.anthems ?? {}, updated: i.updated });

const WEEK = 7 * 864e5;

export async function loadLibrary() {
  let best: TokenIndex | null = null;
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}data/tokens.json`);
    if (r.ok && r.headers.get('content-type')?.includes('json')) best = await r.json();
  } catch { /* offline on the very first visit */ }
  try {
    const cached = await idb<TokenIndex | undefined>('readonly', (s) => s.get('index'));
    if (cached && (!best || cached.updated > best.updated)) best = cached;
  } catch { /* private mode */ }
  if (best) apply(best);
  if (!best || Date.now() - Date.parse(best.updated) > WEEK) void refreshLibrary();
}

export async function refreshLibrary() {
  const { tokens, sources, anthems, updated, loading } = useLibrary.getState();
  if (loading) return;
  useLibrary.setState({ loading: { done: 0, total: 0 }, failed: false });
  try {
    const b = new IndexBuilder(updated ? { tokens, sources, anthems, updated } : undefined);
    await fetchTokens(b, (done, total) => useLibrary.setState({ loading: { done, total } }));
    if (!b.tokens.length) throw new Error('empty');
    const index = b.finish(new Date().toISOString());
    apply(index);
    await idb('readwrite', (s) => s.put(index, 'index')).catch(() => undefined);
  } catch {
    useLibrary.setState({ failed: true });
  } finally {
    useLibrary.setState({ loading: null });
  }
}

/** Workbox ends the names of its own caches with the folder the app runs in. */
export const ownCache = (name: string, scope: string) => name === 'card-images' || (name.startsWith('workbox-') && name.endsWith(scope));

/**
 * Throws away everything that can be downloaded again and starts the app afresh. The game, decks and
 * settings live in localStorage and are left alone. Returns false, untouched, if the app's own server
 * cannot be reached, because clearing would then leave nothing to load.
 */
export async function clearCacheAndReload(): Promise<boolean> {
  const page = location.href.split(/[?#]/)[0];
  try {
    // The unknown query keeps the service worker from answering out of its cache.
    const r = await fetch(`${page}?check=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return false;
  } catch {
    return false;
  }
  await idb('readwrite', (s) => s.clear()).catch(() => undefined);
  // Other apps can live on the same address, such as Manahoard; their offline data is none of our business.
  const scope = new URL('.', page).href;
  if ('caches' in window) await Promise.all((await caches.keys()).filter((k) => ownCache(k, scope)).map((k) => caches.delete(k)));
  if ('serviceWorker' in navigator) await Promise.all((await navigator.serviceWorker.getRegistrations()).filter((r) => r.scope === scope).map((r) => r.unregister()));
  // Refreshes the browser's own copy of the two files that keep their name between versions.
  await Promise.all([page, `${import.meta.env.BASE_URL}data/tokens.json`].map((u) => fetch(u, { cache: 'reload' }).catch(() => undefined)));
  location.replace(page);
  return true;
}

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** "zombie 2/2 decayed" matches name, type, P/T, rules text and colour letters in any order. */
export function searchTokens(tokens: TokenDef[], q: string, limit = 60): TokenDef[] {
  const words = norm(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const scored: [number, TokenDef][] = [];
  for (const d of tokens) {
    let score = Math.min(d.prints.length, 30) / 100;
    let ok = true;
    for (const w of words) {
      let best = 0;
      for (const f of d.faces) {
        const name = norm(f.name);
        const pt = `${f.p}/${f.t}`;
        if (name === w) best = Math.max(best, 10);
        else if (name.startsWith(w)) best = Math.max(best, 7);
        else if (name.includes(` ${w}`)) best = Math.max(best, 5);
        else if (f.p !== null && pt === w) best = Math.max(best, 5);
        else if (norm(f.type).includes(w)) best = Math.max(best, 3);
        else if (w.length > 2 && norm(f.text).includes(w)) best = Math.max(best, 1);
      }
      if (!best) { ok = false; break; }
      score += best;
    }
    if (norm(d.faces[0].name) === norm(q).trim()) score += 10;
    if (ok) scored.push([score, d]);
  }
  return scored.sort((a, b) => b[0] - a[0]).slice(0, limit).map((x) => x[1]);
}

export function searchSources(sources: Record<string, number[]>, q: string, limit = 25): string[] {
  const n = norm(q).trim();
  if (n.length < 2) return [];
  const rank = (s: string) => (norm(s).startsWith(n) ? 0 : norm(s).includes(` ${n}`) ? 1 : 2);
  return Object.keys(sources).filter((s) => norm(s).includes(n)).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b)).slice(0, limit);
}

/** The indexed twin of a built-in token, for effects that create a fixed extra token. */
export function findToken(spec: string): TokenDef | null {
  const ref = seedToken(spec);
  if (!ref) return null;
  const r = ref.faces[0];
  const tokens = useLibrary.getState().tokens;
  const fits = tokens.filter(({ faces: [f, more] }) =>
    !more && f.name === r.name && f.p === r.p && f.t === r.t && [...f.colors].sort().join() === [...r.colors].sort().join() && parseKeywords(f.text).sort().join() === parseKeywords(r.text).sort().join());
  return fits.sort((a, b) => b.prints.length - a.prints.length)[0] ?? ref;
}

/** Saved games and decks keep one print per token; the rest comes back from the index. */
export const slim = (d: TokenDef, print?: Print | null): TokenDef => ({ ...d, prints: (print ? [print] : d.prints).slice(0, 1) });
export function full(d: TokenDef): TokenDef {
  const known = useLibrary.getState().tokens.find((x) => x.key === d.key);
  if (!known) return d;
  const first = d.prints[0];
  return first ? { ...known, prints: [first, ...known.prints.filter((p) => p.id !== first.id || !!p.back !== !!first.back)] } : known;
}

export function sourceTokens(name: string): { name: string; tokens: TokenDef[] } | null {
  const { sources, tokens } = useLibrary.getState();
  if (!lower || lower.of !== sources) {
    lower = { of: sources, map: new Map() };
    for (const k of Object.keys(sources)) for (const n of [k, ...k.split(' // ')]) lower.map.set(n.toLowerCase(), k);
  }
  const key = lower.map.get(name.toLowerCase());
  return key ? { name: key, tokens: sources[key].map((i) => tokens[i]) } : null;
}
let lower: { of: object; map: Map<string, string> } | null = null;

/** Doublers, counter effects and bonuses a card brings along. */
export function effectsOf(name: string): Preset[] {
  const preset = presetsFor(name);
  const a = useLibrary.getState().anthems[name];
  if (!a) return preset;
  const { sub, color, type, ...rest } = a;
  return [...preset, { name, kind: 'anthem', filter: { type: type ?? 'creature', ...(sub ? { sub } : {}), ...(color ? { color } : {}) }, ...rest }];
}
