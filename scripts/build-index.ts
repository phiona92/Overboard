/**
 * Builds public/data/tokens.json from Scryfall's daily bulk file and german.json, the German names, from its search.
 *   npm run index            download (cached for 24 h in .cache) and build
 *   npm run index -- FILE    build from a local default-cards .jsonl.gz
 *
 * "npm run dev" and "npm run build" call it with --if-stale: it then only runs if the file is missing
 * or over a week old, and never fails them. Without the file the app fetches the tokens itself.
 */
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip } from 'node:zlib';
import { IndexBuilder, isTokenCard, parseAnthem } from '../src/data/convert.ts';
import type { SfCard } from '../src/data/convert.ts';
import { GermanBuilder } from '../src/data/german.ts';
import type { GermanCard } from '../src/data/german.ts';
import { germanCards } from '../src/data/scryfall.ts';
import { PRESETS } from '../src/domain/presets.ts';

const headers = { 'User-Agent': 'token-index-builder/1.0', Accept: 'application/json;q=0.9,*/*;q=0.8' };
const target = 'public/data/tokens.json';
const germanTarget = 'public/data/german.json';
const optional = process.argv.includes('--if-stale');
const given = process.argv.slice(2).find((a) => !a.startsWith('--'));
const fresh = (f: string, ms: number) => existsSync(f) && Date.now() - statSync(f).mtimeMs < ms;
if (optional && fresh(target, 7 * 864e5) && fresh(germanTarget, 7 * 864e5)) process.exit(0);

const cache = '.cache/default-cards.jsonl.gz';

async function source(): Promise<string> {
  if (given) return given;
  if (fresh(cache, 864e5)) return cache;
  const meta = await fetch('https://api.scryfall.com/bulk-data/default_cards', { headers });
  if (!meta.ok) throw new Error(`Scryfall answered ${meta.status} for the bulk data list`);
  const { jsonl_download_uri } = (await meta.json()) as { jsonl_download_uri: string };
  const file = await fetch(jsonl_download_uri, { headers });
  if (!file.ok || !file.body) throw new Error(`Scryfall answered ${file.status} for ${jsonl_download_uri}`);
  mkdirSync('.cache', { recursive: true });
  await pipeline(Readable.fromWeb(file.body as never), createWriteStream(cache));
  return cache;
}

const path = await source().catch((e: Error) => {
  if (!optional) throw e;
  console.warn(`Token index not built (${e.message}). The app will load its tokens from Scryfall on first start.`);
  process.exit(0);
});
const tokens: SfCard[] = [];
const makers: SfCard[] = [];
const lords: [string, string][] = [];
const subtypes = new Set<string>();
for await (const line of createInterface({ input: createReadStream(path).pipe(createGunzip()), crlfDelay: Infinity })) {
  if (!line.trim()) continue;
  const c = JSON.parse(line) as SfCard;
  const text = c.oracle_text ?? c.card_faces?.map((f) => f.oracle_text).join('\n') ?? '';
  if (/Creature/.test(c.type_line ?? '')) c.type_line!.split('—')[1]?.trim().split(/[\s/]+/).forEach((w) => subtypes.add(w));
  if (!isTokenCard(c) && c.set_type !== 'memorabilia' && / (get \+|have )/.test(text)) lords.push([c.name, text]);
  if (isTokenCard(c)) tokens.push(c);
  else if (c.all_parts?.length && c.layout !== 'art_series') makers.push(c);
}
// Newest regular print first, special editions after them, missing scans last.
const rank = (c: SfCard) => (c.image_status === 'missing' || c.image_status === 'placeholder' ? '0' : '1') + (c.digital ? '0' : '1') + (c.set_type === 'token' ? '1' : '0') + (c.released_at ?? '');
tokens.sort((a, b) => (rank(a) < rank(b) ? 1 : -1));

const b = new IndexBuilder();
tokens.forEach((c) => b.addCard(c));
makers.forEach((c) => b.addSource(c));
for (const [name, text] of lords) {
  const a = b.anthems[name] ? null : parseAnthem(text, subtypes);
  if (a) b.anthems[name] = a;
}
const index = b.finish(new Date().toISOString());
mkdirSync('public/data', { recursive: true });
const json = JSON.stringify(index);
writeFileSync(target, json);
console.log(`${index.tokens.length} tokens, ${Object.keys(index.sources).length} source cards, ${Object.keys(b.anthems).length} anthems, ${(json.length / 1e6).toFixed(1)} MB`);

/* ---------- German names ---------- */
const germanCache = '.cache/german.json';
try {
  let list: GermanCard[] = [];
  if (fresh(germanCache, 864e5)) list = JSON.parse(readFileSync(germanCache, 'utf8'));
  else {
    // Only what is needed, or the cache would hold prices and legalities as well.
    const lean = ({ name, lang, type_line, printed_name, printed_type_line, card_faces }: GermanCard): GermanCard => ({ name, lang, type_line, printed_name, printed_type_line, card_faces: card_faces?.map((f) => ({ name: f.name, type_line: f.type_line, printed_name: f.printed_name, printed_type_line: f.printed_type_line })) });
    for await (const c of germanCards(headers, [...new Set(PRESETS.map((p) => p.name))])) list.push(lean(c));
    mkdirSync('.cache', { recursive: true });
    writeFileSync(germanCache, JSON.stringify(list));
  }
  const g = new GermanBuilder();
  list.forEach((c) => g.add(c));
  const german = g.finish(index.updated, new Set([...Object.keys(index.sources), ...Object.keys(b.anthems), ...PRESETS.map((p) => p.name)]));
  if (Object.keys(german.types).length < 100) throw new Error(`only ${Object.keys(german.types).length} German types`);
  writeFileSync(germanTarget, JSON.stringify(german));
  console.log(`${Object.keys(german.types).length} German types, ${Object.keys(german.names).length} German card names`);
} catch (e) {
  if (!optional) throw e;
  console.warn(`German names not built (${(e as Error).message}). German search then only knows the commonest tokens.`);
}
