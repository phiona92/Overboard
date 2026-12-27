import type { Print, TokenDef } from '../domain/types.ts';
import type { SfCard } from './convert.ts';
import type { GermanCard } from './german.ts';
import { IndexBuilder, cardDef, isTokenCard, tokenDefs } from './convert.ts';

const API = 'https://api.scryfall.com';
/** search, named and collection are capped at two calls per second. */
const GAP = 550;

let chain: Promise<unknown> = Promise.resolve();
let last = 0;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class ScryfallError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(`Scryfall ${status}`);
    this.status = status;
  }
}

/** One shared queue: calls never overlap, and a 429 pauses everything for the 30 s Scryfall asks for. */
function call<T>(url: string, init?: RequestInit): Promise<T | null> {
  const run = async (): Promise<T | null> => {
    if (init?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    await sleep(Math.max(0, last + GAP - Date.now()));
    last = Date.now();
    const res = await fetch(url.startsWith('http') ? url : API + url, {
      ...init, headers: { Accept: 'application/json;q=0.9,*/*;q=0.8', ...init?.headers },
    });
    if (res.status === 404) return null;
    if (res.status === 429) last = Date.now() + 30_000;
    if (!res.ok) throw new ScryfallError(res.status);
    return (await res.json()) as T;
  };
  const next = chain.then(run, run);
  chain = next.catch(() => undefined);
  return next;
}

interface List { data: SfCard[]; has_more: boolean; next_page?: string; total_cards?: number }

const search = (q: string, extra = '', signal?: AbortSignal) =>
  call<List>(`/cards/search?q=${encodeURIComponent(q)}${extra}`, { signal });

/** Cards to copy. Multilingual, so German names work too. */
export async function searchCards(name: string, signal?: AbortSignal): Promise<TokenDef[]> {
  const words = name.trim().split(/\s+/).map((w) => `name:"${w.replace(/"/g, '')}"`).join(' ');
  const r = await search(`${words} is:permanent`, '&unique=cards&order=edhrec&include_multilingual=true', signal);
  const seen = new Set<string>();
  return (r?.data ?? []).map(cardDef).filter((d) => !seen.has(d.key) && seen.add(d.key)).slice(0, 40);
}

const chunks = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

/** Resolves card names to the tokens they make, for cards newer than the local index. */
export async function tokensOfCards(names: string[]): Promise<{ found: Map<string, TokenDef[]>; missing: string[] }> {
  const cards: SfCard[] = [];
  const missing: string[] = [];
  for (const part of chunks(names, 75)) {
    const r = await collection(part.map((name) => ({ name })));
    cards.push(...r.data);
    missing.push(...r.not_found.map((x) => x.name ?? ''));
  }
  const ids = [...new Set(cards.flatMap((c) => (c.all_parts ?? []).filter((p) => p.component === 'token' && p.id !== c.id).map((p) => p.id)))];
  const b = new IndexBuilder();
  for (const part of chunks(ids, 75)) (await collection(part.map((id) => ({ id })))).data.filter(isTokenCard).forEach((c) => b.addCard(c));
  const found = new Map<string, TokenDef[]>();
  for (const c of cards) found.set(c.name, b.resolve(c).map((i) => b.tokens[i]));
  return { found, missing };
}

const collection = async (identifiers: { id?: string; name?: string }[]) =>
  (await call<{ data: SfCard[]; not_found: { name?: string }[] }>('/cards/collection', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifiers }),
  })) ?? { data: [], not_found: [] };

/** A single card by (possibly misspelt or German) name. */
export async function tokensOfCard(name: string): Promise<{ name: string; tokens: TokenDef[] } | null> {
  const c = (await call<SfCard>(`/cards/named?fuzzy=${encodeURIComponent(name)}`))
    ?? (await search(name, '&include_multilingual=true'))?.data[0];
  if (!c) return null;
  const { found } = await tokensOfCards([c.name]);
  return { name: c.name, tokens: found.get(c.name) ?? [] };
}

export async function allPrints(d: TokenDef): Promise<Print[]> {
  const out = [...d.prints];
  for (const part of chunks(d.oids.slice(0, 45), 15)) {
    const q = part.map((o) => `oracleid:${o}`).join(' or ');
    const r = await search(`(${q})`, '&unique=prints&order=released&include_extras=true');
    for (const c of r?.data ?? []) {
      const defs = d.kind === 'card' ? [cardDef(c)] : tokenDefs(c).filter((x) => x.key === d.key);
      for (const p of defs.flatMap((x) => x.prints)) if (!out.some((x) => x.id === p.id && !!x.back === !!p.back)) out.push(p);
    }
  }
  return out;
}

/** Walks all token cards through the search API: about 20 calls, merged into what is there. */
export async function fetchTokens(b: IndexBuilder, progress: (done: number, total: number) => void) {
  let url: string | undefined =
    `${API}/cards/search?q=${encodeURIComponent('is:token or t:emblem')}&unique=cards&order=released&include_extras=true`;
  let done = 0;
  while (url) {
    const r: List | null = await call<List>(url);
    if (!r) break;
    r.data.filter(isTokenCard).forEach((c) => b.addCard(c));
    done += r.data.length;
    progress(done, r.total_cards ?? done);
    url = r.has_more ? r.next_page : undefined;
  }
}

/** English name for a card printed in any language, for decklists in German. */
export async function englishName(name: string): Promise<string | null> {
  return (await search(`"${name.replace(/"/g, '')}"`, '&include_multilingual=true'))?.data[0]?.name ?? null;
}

/** German printings of all cards that make tokens, boost others or change counters, and of the cards named: about 40 calls. Outside a browser Scryfall asks for a User-Agent. */
export async function* germanCards(headers: Record<string, string>, names: string[]): AsyncGenerator<GermanCard> {
  const wanted = ['o:token or o:emblem or o:"counters" or o:/get \\+\\d/ or (o:"you control" o:have)', ...chunks(names, 15).map((part) => part.map((n) => `!"${n}"`).join(' or '))];
  for (const q of wanted) {
    let url: string | undefined = `${API}/cards/search?q=${encodeURIComponent(`lang:de (${q})`)}&unique=cards&order=name&include_multilingual=true`;
    while (url) {
      // The build must not hang on one slow answer.
      const r: List | null = await call<List>(url, { headers, signal: AbortSignal.timeout(30_000) });
      if (!r) break;
      yield* r.data;
      url = r.has_more ? r.next_page : undefined;
    }
  }
}
