import { create } from 'zustand';
import { cancelCombat, emptyGame } from './domain/board.ts';
import type { Mutation } from './domain/board.ts';
import type { Handoff } from './domain/handoff.ts';
import * as T from './domain/table.ts';
import type { Hit, Seat, Sent, Table } from './domain/table.ts';
import type { Effect, Game, TokenDef } from './domain/types.ts';

const raw = (key: string): unknown => {
  try { return JSON.parse(localStorage.getItem(`tb.${key}`) ?? 'null'); } catch { return null; }
};
const read = <T,>(key: string, fallback: T): T => ({ ...fallback, ...(raw(key) as T | null) });
const write = (key: string, v: unknown): boolean => {
  try { localStorage.setItem(`tb.${key}`, JSON.stringify(v)); return true; } catch { return false; /* storage blocked or full */ }
};

/* ---------- things that outlive a game ---------- */

export type Theme = 'system' | 'light' | 'dark' | 'oled';
export type Lang = 'system' | 'de' | 'en';

export interface Deck { id: string; name: string; tokens: { def: TokenDef; from: string[] }[]; cards: string[] }

interface Prefs {
  theme: Theme;
  lang: Lang;
  awake: boolean;
  /** Names of those who play along without using this screen. */
  opponents: string[];
  favourites: TokenDef[];
  decks: Deck[];
}
/** Up to version 1 there was a single player, whose recent tokens and deck were kept here. */
interface OldPrefs { recent?: TokenDef[]; activeDeck?: string | null }

export const usePrefs = create<Prefs>(() =>
  read('prefs', { theme: 'system', lang: 'system', awake: true, opponents: ['', '', ''], favourites: [], decks: [] }));
usePrefs.subscribe((s) => write('prefs', s));
// A deck may arrive in another tab. Without this, the next change here would overwrite it.
if (typeof window !== 'undefined') window.addEventListener('storage', (e) => { if (e.key === 'tb.prefs' && e.newValue) usePrefs.setState(JSON.parse(e.newValue)); });

export const toggleFavourite = (d: TokenDef) =>
  usePrefs.setState((s) => ({
    favourites: s.favourites.some((x) => x.key === d.key) ? s.favourites.filter((x) => x.key !== d.key) : [...s.favourites, d],
  }));
export function deleteDeck(id: string) {
  usePrefs.setState((s) => ({ decks: s.decks.filter((d) => d.id !== id) }));
  useTable.setState(({ table }) => ({ table: { ...table, seats: table.seats.map((s) => (s.deck === id ? { ...s, deck: null } : s)) } }));
}

/* ---------- table with a history for each seat ---------- */

/** What undo brings back; name, colour and deck are not part of it. */
type Snap = Pick<Seat, 'game' | 'life' | 'counters' | 'cmd' | 'out' | 'stays'>;
type Turn = Pick<Table, 'turn' | 'active' | 'monarch' | 'initiative' | 'done'>;
export interface Entry extends Snap {
  label: string;
  at: number;
  /** Steps that belong together across seats, such as the end of a turn. */
  group?: string;
  turn?: Turn;
  /** Damage this seat had announced to others. */
  sent?: Sent[];
  /** Damage that this step dealt with. */
  hit?: Hit;
  /** The whole table before a new game. */
  table?: Table;
  /** Quick changes of the same kind form one step. */
  streak?: string;
}
interface Tables { table: Table; past: Entry[][]; future: Entry[][] }
const LIMIT = 80;
const KEEP = 15;

const snap = ({ game, life, counters, cmd, out, stays }: Seat): Snap => ({ game, life, counters, cmd, out, stays });
const turnOf = ({ turn, active, monarch, initiative, done }: Table): Turn => ({ turn, active, monarch, initiative, done });
const sentIn = (t: Table, i: number) => { const sent = T.sentBy(t, i); return sent.length ? { sent } : {}; };
const none = (t: Table): Entry[][] => t.seats.map(() => []);

/** Fills in what an older version did not save. */
function complete(t: Table): Table {
  return { ...T.newTable(1), ...t, seats: t.seats.map((s, i) => ({ ...T.newSeat(i), ...s, game: { ...emptyGame(), ...s.game } })) };
}

/** A board from the time before seats becomes the first one, with its history. */
export function fromGame(game: Game, past: { game: Game; label: string; at: number }[] = [], old: OldPrefs = {}): Tables {
  const t = T.newTable(1);
  const seat = { ...t.seats[0], game: { ...emptyGame(), ...game }, recent: old.recent ?? [], deck: old.activeDeck ?? null };
  const table = { ...t, seats: [seat], turn: game.turn?.n ?? 1 };
  return { table, past: [past.map((e) => ({ ...snap(seat), ...e }))], future: [[]] };
}

function load(): Tables {
  const saved = raw('table') as Tables | null;
  try {
    if (saved?.table?.seats?.length) { const table = complete(saved.table); return { table, past: table.seats.map((_, i) => saved.past?.[i] ?? []), future: none(table) }; }
    const old = raw('game') as { game?: Game; past?: { game: Game; label: string; at: number }[] } | null;
    if (Array.isArray(old?.game?.stacks)) return fromGame(old.game, old.past, (raw('prefs') as OldPrefs | null) ?? {});
  } catch { /* unreadable: start afresh */ }
  const table = T.newTable(1);
  return { table, past: none(table), future: none(table) };
}

export const useTable = create<Tables>(load);

let timer: ReturnType<typeof setTimeout> | undefined;
const save = () => {
  clearTimeout(timer);
  const { table, past } = useTable.getState();
  // Rather lose the history than the board when the browser's space runs out.
  if (!write('table', { table, past: past.map((p) => p.slice(-KEEP)) })) write('table', { table, past: [] });
};
useTable.subscribe(() => {
  clearTimeout(timer);
  timer = setTimeout(save, 250);
});
if (typeof window !== 'undefined') window.addEventListener('pagehide', save);

export const seatOf = (i: number) => useTable.getState().table.seats[i];

/** Changes the table; seats listed in "record" get one step of undo each. */
export function change(label: string, record: number[], fn: (t: Table) => Table, extra: Partial<Entry> = {}) {
  const { table, past, future } = useTable.getState();
  const next = fn(table);
  if (next === table) return;
  const at = Date.now();
  useTable.setState({
    table: next,
    past: past.map((p, i) => {
      if (!record.includes(i)) return p;
      const last = p.at(-1);
      if (extra.streak && last?.streak === extra.streak && at - last.at < 2000) return [...p.slice(0, -1), { ...last, at }];
      return [...p, { ...snap(table.seats[i]), ...sentIn(table, i), label, at, ...extra }].slice(-LIMIT);
    }),
    future: future.map((f, i) => (record.includes(i) ? [] : f)),
  });
}

/** Changes the board of one seat. Whoever is being attacked from there sees the new numbers at once. */
export function act(i: number, label: string, fn: (g: Game) => Game, extra: Partial<Entry> = {}) {
  change(label, [i], (t) => {
    const g = fn(t.seats[i].game);
    return g === t.seats[i].game ? t : T.syncHits(T.mapSeat(t, i, (s) => ({ ...s, game: g })), i);
  }, extra);
}
export function actOn(i: number, label: string, fn: (g: Game) => Mutation, extra: Partial<Entry> = {}): string {
  let id = '';
  act(i, label, (g) => {
    const m = fn(g);
    id = m.id;
    return m.game;
  }, extra);
  return id;
}
/** Life, counters and the like. */
export const actSeat = (i: number, label: string, fn: (s: Seat) => Seat, extra: Partial<Entry> = {}) =>
  change(label, [i], (t) => { const s = fn(t.seats[i]); return s === t.seats[i] ? t : T.mapSeat(t, i, () => s); }, extra);
/** Name, colour and deck: not worth a step of undo. */
export const setProfile = (i: number, p: Partial<Pick<Seat, 'name' | 'color' | 'deck' | 'recent'>>) =>
  useTable.setState(({ table }) => ({ table: T.mapSeat(table, i, (s) => ({ ...s, ...p })) }));
export const remember = (i: number, d: TokenDef) => setProfile(i, { recent: [d, ...seatOf(i).recent.filter((x) => x.key !== d.key)].slice(0, 24) });

let groups = 0;
const newGroup = () => `${Date.now().toString(36)}-${groups++}`;

/** Marks a step that also moves something all players share. */
export const actTable = (i: number, label: string, fn: (t: Table) => Table) => change(label, [i], fn, { turn: turnOf(useTable.getState().table) });
/** Not worth a step of undo: day and night, the choice of counters. */
export const setTable = (fn: (t: Table) => Table) => useTable.setState(({ table }) => ({ table: fn(table) }));

/** "Take" or "drop" also deals with the damage that is still open. */
export function endTurn(label: string, open: 'take' | 'drop' = 'drop') {
  const { table: t } = useTable.getState();
  let from = t;
  if (open === 'take') for (const { i, h } of T.openHits(t)) from = T.settleHit(from, i, h.id, true);
  const next = T.endTurn(from);
  // Whoever is not touched by the end of the turn should not find it in their history.
  const mark = (s: Seat) => JSON.stringify([s.game.stacks, s.life, s.counters, s.hits, !!s.game.combat]);
  const record = t.seats.map((_, i) => i).filter((i) => i === t.active || i === next.active || mark(t.seats[i]) !== mark(next.seats[i]));
  change(label, record, () => next, { group: newGroup(), turn: turnOf(t) });
}
export function leaveGame(i: number, label: string) {
  const { table: t } = useTable.getState();
  const next = T.leaveGame(t, i);
  change(label, next.active === t.active || next.active === i ? [i] : [i, next.active], () => next, { group: newGroup(), turn: turnOf(t) });
}
/** The attack never happened, so nobody has damage to expect from it. */
export function cancelAttack(i: number, label: string) {
  change(label, [i], (t) => {
    const id = t.seats[i].game.combat?.id;
    const next = T.mapSeat(t, i, (s) => ({ ...s, game: cancelCombat(s.game) }));
    return { ...next, seats: next.seats.map((s) => (s.hits.some((h) => h.id === id) ? { ...s, hits: s.hits.filter((h) => h.id !== id) } : s)) };
  });
}
export function settleHit(i: number, id: string, take: boolean, label: string) {
  const hit = seatOf(i).hits.find((h) => h.id === id);
  if (hit) change(label, [i], (t) => T.settleHit(t, i, id, take), { hit });
}

/** Goes back several steps at once when picked from the history list. */
export function undo(i: number, steps = 1) { for (let k = 0; k < steps; k++) step(i, true); }
export const redo = (i: number) => step(i, false);

/** One step back or forward: the board of the entry and the one on the table change places. */
function step(i: number, back: boolean) {
  const { table, past, future } = useTable.getState();
  const at = (j: number) => (back ? past[j]?.at(-1) : future[j]?.[0]);
  const e = at(i);
  if (!e) return;
  if (e.table) {
    const t = complete(e.table);
    useTable.setState({ table: t, past: none(t), future: none(t) });
    resetUi(t.seats.length);
    return;
  }
  // Seats that have moved on since the end of a turn keep what they did.
  const hit = (j: number) => j === i || (!!e.group && at(j)?.group === e.group);
  const swapped = (j: number): Entry => {
    const { sent, ...x } = at(j)!;
    return { ...x, ...snap(table.seats[j]), ...sentIn(table, j), ...(x.turn ? { turn: turnOf(table) } : {}) };
  };
  let t: Table = { ...table, ...e.turn, seats: table.seats.map((s, j) => (hit(j) ? { ...s, ...snap(at(j)! as unknown as Seat) } : s)) };
  for (let j = 0; j < t.seats.length; j++) {
    if (!hit(j)) continue;
    const x = at(j)!;
    if (x.hit && back) t = T.unsettle(t, j, x.hit);
    if (x.hit && !back) t = { ...T.settleHit(t, j, x.hit.id, false) };
    t = T.resend(t, j, x.sent ?? []);
  }
  useTable.setState({
    table: t,
    past: past.map((p, j) => (!hit(j) ? p : back ? p.slice(0, -1) : [...p, swapped(j)])),
    future: future.map((f, j) => (!hit(j) ? f : back ? [swapped(j), ...f] : f.slice(1))),
  });
}

/* ---------- new game ---------- */

export interface Setup extends Pick<Table, 'shape' | 'start' | 'on'> { seats: Pick<Seat, 'name' | 'color' | 'deck'>[] }

/** With fresh = false only the seats change and everybody keeps their board. */
export function startTable(setup: Setup, opt: { fresh: boolean; keepEffects: boolean; first: number }, label: string) {
  const { table: old } = useTable.getState();
  const seats = setup.seats.map((p, i): Seat => {
    const was = old.seats[i], base = was ?? T.newSeat(i, setup.start);
    if (!opt.fresh) return { ...base, ...p, hits: [] };
    const effects = opt.keepEffects ? base.game.effects.map((e): Effect => ({ ...e, on: false })) : [];
    return { ...T.newSeat(i, setup.start), recent: base.recent, ...p, game: { ...emptyGame(), effects } };
  });
  const n = seats.length, fits = (x: number | null) => (x !== null && x < n ? x : null);
  const table: Table = opt.fresh
    ? { ...T.newTable(1), ...setup, seats, active: opt.first, first: opt.first }
    : { ...old, ...setup, seats, active: fits(old.active) ?? 0, first: fits(old.first) ?? 0, monarch: fits(old.monarch), initiative: fits(old.initiative) };
  // An attack on somebody who is no longer there would point nowhere.
  if (!opt.fresh && n !== old.seats.length) table.seats = seats.map((s) => ({ ...s, game: { ...s.game, combat: null, stacks: s.game.stacks.map((x) => (x.atk === null ? x : { ...x, atk: null })) } }));
  const at = Date.now(), empty = old.seats.every((s) => !s.game.stacks.length);
  useTable.setState({ table, past: seats.map((s) => (empty && old.seats.length === 1 ? [] : [{ ...snap(s), label, at, table: old }])), future: none(table) });
  resetUi(n);
}

/* ---------- backup ---------- */

export const exportAll = () => JSON.stringify({ app: 'overboard', v: 2, table: useTable.getState().table, prefs: usePrefs.getState() });
export function importAll(text: string) {
  const d = JSON.parse(text);
  const now = Array.isArray(d?.table?.seats) && d.table.seats.length > 0 && d.table.seats.every((s: Seat) => Array.isArray(s?.game?.stacks));
  if (!['overboard', 'token-board'].includes(d?.app) || (!now && !Array.isArray(d.game?.stacks))) throw new Error('format');
  const next = now ? { table: complete(d.table), past: none(d.table), future: none(d.table) } : fromGame(d.game, [], d.prefs);
  usePrefs.setState(d.prefs);
  useTable.setState(next);
  resetUi(next.table.seats.length);
}

/* ---------- interface state, for each seat ---------- */

export type Dialog =
  | { type: 'add'; tab?: 'token' | 'source' | 'card' | 'deck' | 'custom'; handoff?: Handoff }
  | { type: 'detail'; id: string; n: number }
  | { type: 'count'; id: string }
  | { type: 'scope'; id: string }
  | { type: 'effects' }
  | { type: 'actions' }
  | { type: 'settings' }
  | { type: 'history' }
  | { type: 'share' }
  | { type: 'menu' }
  | { type: 'life' }
  | { type: 'profile' }
  | { type: 'features' }
  | { type: 'setup' }
  | null;

export type Scope = number | 'all';

export interface SeatUi {
  dialog: Dialog;
  selected: string | null;
  scope: Record<string, Scope>;
  toast: { text: string; id: number; undo?: boolean } | null;
  /** Text field the seat's own keyboard writes into. */
  field: string | null;
  /** Stack whose number of attackers is being chosen. */
  last: string | null;
}
const freshUi = (): SeatUi => ({ dialog: null, selected: null, scope: {}, toast: null, field: null, last: null });

interface Ui { seats: SeatUi[]; /** The turn cannot end yet, because damage or an attack is still open. */ ask: boolean }
export const useUi = create<Ui>(() => ({ seats: useTable.getState().table.seats.map(freshUi), ask: false }));
const resetUi = (n: number) => useUi.setState({ seats: Array.from({ length: n }, freshUi), ask: false });

export const setUi = (i: number, p: Partial<SeatUi>) => useUi.setState((u) => ({ seats: u.seats.map((s, j) => (j === i ? { ...s, ...p } : s)) }));
export const open = (i: number, dialog: Dialog) => setUi(i, { dialog, field: null, selected: null });
export const close = (i: number) => setUi(i, { dialog: null, field: null });
export const setScope = (i: number, id: string, s: Scope) => setUi(i, { scope: { ...useUi.getState().seats[i].scope, [id]: s } });

const toastTimers: ReturnType<typeof setTimeout>[] = [];
/** With undo, the message carries a button to take the step back. */
export function toast(i: number, text: string, withUndo = false) {
  clearTimeout(toastTimers[i]);
  setUi(i, { toast: { text, id: Date.now(), undo: withUndo } });
  toastTimers[i] = setTimeout(() => setUi(i, { toast: null }), Math.max(3500, text.length * 50));
}
