import * as B from './board.ts';
import type { Shape } from './seats.ts';
import type { Game, TokenDef } from './types.ts';

export const FEATURES = ['life', 'cmd', 'poison', 'energy', 'xp', 'rad', 'tax', 'speed', 'storm', 'mono', 'day'] as const;
export type Feature = (typeof FEATURES)[number];
/** Those that are a plain number per player. */
export const COUNTERS: Feature[] = ['poison', 'energy', 'xp', 'rad', 'tax', 'speed', 'storm'];

/** Combat damage on its way to a player, waiting to be taken, corrected for blocks or waved off. */
export interface Hit { /** The combat it comes from. */ id: string; by: number; damage: number; infect: number; bodies: number; flying: number; trample: number; /** Correction by the defending player. */ adj: number }

export interface Seat {
  name: string;
  color: number;
  /** Deck whose tokens are offered first. */
  deck: string | null;
  recent: TokenDef[];
  game: Game;
  life: number;
  counters: Partial<Record<Feature, number>>;
  /** Commander damage taken, by the number of the player who dealt it. */
  cmd: Record<number, number>;
  hits: Hit[];
  out: boolean;
  /** Plays on although a rule says the game is lost. */
  stays: boolean;
}

export interface Table {
  shape: Shape;
  seats: Seat[];
  turn: number;
  active: number;
  /** Who began: a round is over when the turn comes back here. */
  first: number;
  start: number;
  on: Partial<Record<Feature, boolean>>;
  monarch: number | null;
  initiative: number | null;
  day: 'day' | 'night' | null;
  /** Damage already dealt with, as "combat:seat", so that the attacker's later changes do not bring it back. */
  done: string[];
}

/** Red is missing on purpose: it always means fighting and dying. */
export const COLORS = ['#2f6b3a', '#0b6e75', '#1f5fae', '#4b3fa8', '#a3285a', '#b4480f', '#7a5a00', '#5b4a3f'];
const FIRST_COLORS = [0, 2, 5, 1];

export const newSeat = (i: number, life = 40): Seat => ({
  name: '', color: FIRST_COLORS[i] ?? i, deck: null, recent: [], game: B.emptyGame(), life, counters: {}, cmd: {}, hits: [], out: false, stays: false,
});
export const newTable = (n = 1): Table => ({
  shape: 'pair', seats: Array.from({ length: n }, (_, i) => newSeat(i)), turn: 1, active: 0, first: 0, start: 40, on: {}, monarch: null, initiative: null, day: null, done: [],
});

export const mapSeat = (t: Table, i: number, fn: (s: Seat) => Seat): Table => ({ ...t, seats: t.seats.map((s, j) => (j === i ? fn(s) : s)) });

export function setFeature(t: Table, f: Feature, on: boolean): Table {
  const next = { ...t.on, [f]: on };
  // Commander damage comes off the life total, so one makes no sense without the other.
  if (f === 'cmd' && on) next.life = true;
  if (f === 'life' && !on) next.cmd = false;
  return { ...t, on: next };
}

/* ---------- life and counters ---------- */

export const addLife = (s: Seat, n: number): Seat => ({ ...s, life: s.life + n });

/** Commander damage is damage too, so the life total follows. */
export function addCommander(s: Seat, by: number, n: number): Seat {
  const was = s.cmd[by] ?? 0, now = Math.max(0, was + n);
  return now === was ? s : { ...s, cmd: { ...s.cmd, [by]: now }, life: s.life - (now - was) };
}

export function addCounter(s: Seat, f: Feature, n: number): Seat {
  const now = Math.min(f === 'speed' ? 4 : 9999, Math.max(0, (s.counters[f] ?? 0) + n));
  return now === (s.counters[f] ?? 0) ? s : { ...s, counters: { ...s.counters, [f]: now } };
}

export const worstCommander = (s: Seat) => Math.max(0, ...Object.values(s.cmd));

export function lost(t: Table, s: Seat): 'life' | 'poison' | 'cmd' | null {
  if (s.out || s.stays) return null;
  if (t.on.life && s.life <= 0) return 'life';
  if (t.on.poison && (s.counters.poison ?? 0) >= 10) return 'poison';
  if (t.on.cmd && worstCommander(s) >= 21) return 'cmd';
  return null;
}

/* ---------- attacks between seats ---------- */

export const hitTotal = (h: Hit) => Math.max(0, h.damage + h.infect + h.adj);
const key = (id: string, seat: number) => `${id}:${seat}`;

/**
 * Brings what the defenders see in line with the attack as it is now, so a boost after blocks still counts.
 * Whoever has already settled their part is left alone.
 */
export function syncHits(t: Table, by: number): Table {
  const g = t.seats[by].game, id = g.combat?.id;
  if (g.combat?.phase !== 'fight' || !id || t.seats.length === 1) return t;
  const sum = B.attackSummary(g);
  return {
    ...t,
    seats: t.seats.map((s, j) => {
      if (j === by || s.out || t.done.includes(key(id, j))) return s;
      const old = s.hits.find((h) => h.id === id), x = sum[j];
      if (!x) return old ? { ...s, hits: s.hits.filter((h) => h !== old) } : s;
      const now: Hit = { id, by, damage: x.power, infect: x.infect, bodies: x.bodies, flying: x.flying, trample: x.trample, adj: old?.adj ?? 0 };
      return { ...s, hits: old ? s.hits.map((h) => (h === old ? now : h)) : [...s.hits, now] };
    }),
  };
}

export interface Sent { to: number; hit: Hit }
/** Damage of one attacker that is still waiting somewhere. */
export const sentBy = (t: Table, by: number): Sent[] => t.seats.flatMap((s, to) => s.hits.filter((h) => h.by === by).map((hit) => ({ to, hit })));

export const dropHitsOf = (t: Table, by: number): Table =>
  ({ ...t, seats: t.seats.map((s) => (s.hits.some((h) => h.by === by) ? { ...s, hits: s.hits.filter((h) => h.by !== by) } : s)) });

/** Undo: the damage waits again as it did then, except where somebody has dealt with it since. */
export function resend(t: Table, by: number, sent: Sent[]): Table {
  let next = dropHitsOf(t, by);
  for (const { to, hit } of sent) if (next.seats[to] && !next.seats[to].out && !next.done.includes(key(hit.id, to))) next = mapSeat(next, to, (s) => ({ ...s, hits: [...s.hits, hit] }));
  return syncHits(next, by);
}

export const setAdjust = (t: Table, i: number, id: string, adj: number) => mapSeat(t, i, (s) => ({ ...s, hits: s.hits.map((h) => (h.id === id ? { ...h, adj } : h)) }));

/** take: the damage counts. Otherwise it is waved off. Either way the attacker no longer updates it. */
export function settleHit(t: Table, i: number, id: string, take: boolean): Table {
  const h = t.seats[i].hits.find((x) => x.id === id);
  if (!h) return t;
  const next = mapSeat(t, i, (s) => {
    let r: Seat = { ...s, hits: s.hits.filter((x) => x !== h) };
    if (take) {
      const all = hitTotal(h), infect = Math.min(h.infect, all);
      if (t.on.life) r = addLife(r, infect - all);
      if (infect) r = addCounter(r, 'poison', infect);
    }
    return r;
  });
  return { ...next, done: [...t.done, key(id, i)].slice(-40) };
}
/** Undo of the above. */
export const unsettle = (t: Table, i: number, h: Hit): Table =>
  ({ ...mapSeat(t, i, (s) => ({ ...s, hits: [...s.hits, h] })), done: t.done.filter((k) => k !== key(h.id, i)) });

export const openHits = (t: Table) => t.seats.flatMap((s, i) => s.hits.map((h) => ({ i, h })));
export const unconfirmed = (t: Table) => t.seats.findIndex((s) => s.game.combat?.phase === 'declare' && s.game.stacks.some((x) => x.atk !== null));

/* ---------- turns ---------- */

const alive = (t: Table) => t.seats.filter((s) => !s.out).length;

function advance(t: Table): Table {
  if (t.seats.length === 1) return { ...t, turn: t.turn + 1 };
  if (!alive(t)) return t;
  let { active, turn } = t;
  do {
    active = (active + 1) % t.seats.length;
    if (active === t.first) turn++;
  } while (t.seats[active].out);
  return mapSeat({ ...t, active, turn }, active, (s) => ({ ...s, game: B.untapStep(s.game) }));
}

/** "Until end of turn" and damage end for everybody at once; then the next player untaps. A lone player untaps when their turn comes around. */
export function endTurn(t: Table): Table {
  const seats = t.seats.map((s): Seat => {
    const g = s.game.combat?.phase === 'fight' ? B.endCombat(s.game) : s.game.combat ? B.cancelCombat(s.game) : s.game;
    return { ...s, hits: [], game: B.endTurn(g).game, counters: s.counters.storm ? { ...s.counters, storm: 0 } : s.counters };
  });
  return advance({ ...t, seats });
}

/** Their permanents leave with them (CR 800.4a), and the monarchy passes to the active player (CR 725.4). */
export function leaveGame(t: Table, i: number): Table {
  let next = mapSeat(dropHitsOf(t, i), i, (s) => ({ ...s, out: true, hits: [], game: { ...s.game, stacks: [], combat: null } }));
  if (t.active === i && alive(next)) next = advance(next);
  const heir = alive(next) ? next.active : null;
  if (next.monarch === i) next = { ...next, monarch: heir };
  if (next.initiative === i) next = { ...next, initiative: heir };
  return next;
}
