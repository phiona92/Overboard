import type { Effect, Filter, Game, Leave, Print, Stack, TokenDef } from './types.ts';
import { MINUS, PLUS } from './types.ts';
import { canAttack, combatDamage, doomed, faceOf, isCreature, matches, stats } from './tokens.ts';

let seq = 0;
export const uid = () => `${Date.now().toString(36)}${(seq++).toString(36)}`;

export const emptyGame = (): Game => ({
  defs: {},
  stacks: [],
  effects: [],
  turn: { n: 1, created: 0, died: 0, sacrificed: 0 },
  combat: null,
  offboard: { creature: 0, artifact: 0 },
});

export const newStack = (def: string, count: number, patch: Partial<Stack> = {}): Stack => ({
  id: uid(), def, count, print: null, face: 0, tapped: false, sick: true, base: null, counters: {},
  tp: 0, tt: 0, tkw: [], kw: [], dmg: 0, atk: null, leave: null, animated: false, phased: false, pin: null,
  ...patch,
});

function mergeKey(s: Stack): string {
  const { id: _id, count: _count, ...rest } = s;
  return JSON.stringify({
    ...rest,
    print: s.print && [s.print.id, !!s.print.back],
    kw: [...s.kw].sort(),
    tkw: [...s.tkw].sort(),
    counters: Object.entries(s.counters).sort(([a], [b]) => (a < b ? -1 : 1)),
  });
}

function cleanCounters(c: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  // CR 704.5q: +1/+1 and -1/-1 counters annihilate in pairs.
  const pair = Math.min(c[PLUS] ?? 0, c[MINUS] ?? 0);
  for (const [k, v] of Object.entries(c)) {
    const n = k === PLUS || k === MINUS ? v - pair : v;
    if (n > 0) out[k] = n;
  }
  return out;
}

/** Cancels counters, drops empty stacks, merges identical ones. The earliest stack keeps its id and place. */
export function normalize(stacks: Stack[]): { stacks: Stack[]; alias: Record<string, string> } {
  const seen = new Map<string, number>();
  const out: Stack[] = [];
  const alias: Record<string, string> = {};
  for (const raw of stacks) {
    if (raw.count <= 0) continue;
    const s = { ...raw, counters: cleanCounters(raw.counters), dmg: Math.max(0, raw.dmg) };
    const k = mergeKey(s);
    const at = seen.get(k);
    if (at === undefined) {
      seen.set(k, out.length);
      out.push(s);
      alias[s.id] = s.id;
    } else {
      out[at] = { ...out[at], count: out[at].count + s.count };
      alias[s.id] = out[at].id;
    }
  }
  return { stacks: out, alias };
}

function settle(g: Game, stacks: Stack[]): Game {
  const r = normalize(stacks);
  let combat = g.combat;
  if (combat) {
    const losses: Record<string, number> = {};
    for (const [id, n] of Object.entries(combat.losses)) {
      const to = r.alias[id];
      const s = r.stacks.find((x) => x.id === to);
      if (s && s.atk !== null) losses[to] = Math.min(s.count, (losses[to] ?? 0) + n);
    }
    combat = { ...combat, losses };
  }
  return { ...g, stacks: r.stacks, combat };
}

export interface Mutation { game: Game; id: string }

/** Changes n tokens of a stack, splitting it if n is smaller, and reports where they ended up. */
export function mutate(g: Game, id: string, n: number | 'all', fn: (s: Stack) => Partial<Stack>): Mutation {
  const at = g.stacks.findIndex((s) => s.id === id);
  if (at < 0) return { game: g, id };
  const s = g.stacks[at];
  const take = n === 'all' ? s.count : Math.max(1, Math.min(n, s.count));
  const list = [...g.stacks];
  let target = id;
  if (take === s.count) list[at] = { ...s, ...fn(s) };
  else {
    target = uid();
    list[at] = { ...s, count: s.count - take };
    const part = { ...s, id: target, count: take, ...fn(s) };
    // An existing twin absorbs the split-off part; only a new state gets a tile next to its origin.
    const merges = normalize([...list, part]).alias[target] !== target;
    list.splice(merges ? list.length : at + 1, 0, part);
  }
  const { alias } = normalize(list);
  return { game: settle(g, list), id: alias[target] ?? target };
}

export function mutateAll(g: Game, pick: (s: Stack) => boolean, fn: (s: Stack) => Partial<Stack>): Game {
  return settle(g, g.stacks.map((s) => (pick(s) ? { ...s, ...fn(s) } : s)));
}

/* ---------- tapping ---------- */

/** CR 122.1d: a stun counter is removed instead of untapping. */
const untapPatch = (s: Stack): Partial<Stack> =>
  s.tapped && s.counters.stun ? { counters: { ...s.counters, stun: s.counters.stun - 1 } } : { tapped: false };

export const setTapped = (g: Game, id: string, n: number | 'all', tapped: boolean): Mutation =>
  mutate(g, id, n, (s) => (tapped ? { tapped: true } : untapPatch(s)));

export const untapWhere = (g: Game, pick: (s: Stack) => boolean): Game => mutateAll(g, pick, untapPatch);

/* ---------- counters ---------- */

/** Additive modifiers first, then multipliers: the order a player would choose. Vizier of Remedies subtracts. */
export function modifiedCounters(g: Game, s: Stack, kind: string, n: number): number {
  if (n <= 0) return n;
  const face = faceOf(g, s);
  const creature = isCreature(g, s);
  const hit = (e: Effect) =>
    e.on && e.kind === 'counter' && (!e.filter.counter || e.filter.counter === kind) && matches(face, creature, e.filter);
  let out = n;
  for (const e of g.effects) if (hit(e) && e.op === '+') out += (e.n ?? 1) * e.copies;
  for (const e of g.effects) if (hit(e) && e.op === 'x') out *= (e.n ?? 2) ** e.copies;
  return Math.max(0, out);
}

const withCounter = (s: Stack, kind: string, n: number): Partial<Stack> => ({
  counters: cleanCounters({ ...s.counters, [kind]: Math.max(0, (s.counters[kind] ?? 0) + n) }),
});

export const addCounters = (g: Game, id: string, n: number | 'all', kind: string, amount: number, fx = true): Mutation =>
  mutate(g, id, n, (s) => withCounter(s, kind, fx ? modifiedCounters(g, s, kind, amount) : amount));

/** The rail's −1: takes a +1/+1 counter off if there is one, otherwise places a −1/−1 counter. */
export const minusOne = (g: Game, id: string, n: number | 'all'): Mutation =>
  mutate(g, id, n, (s) => (s.counters[PLUS] ? withCounter(s, PLUS, -1) : withCounter(s, MINUS, 1)));

/** One more of each kind already there; counter modifiers apply per kind. */
export function proliferate(g: Game, ids?: Set<string>): Game {
  return mutateAll(g, (s) => !s.phased && Object.keys(s.counters).length > 0 && (!ids || ids.has(s.id)), (s) => {
    const counters = { ...s.counters };
    for (const k of Object.keys(counters)) counters[k] += modifiedCounters(g, s, k, 1);
    return { counters };
  });
}

/* ---------- damage ---------- */

/** CR 122.1c: a shield counter is used up instead of the damage. */
const damagePatch = (s: Stack, n: number): Partial<Stack> =>
  n > 0 && s.counters.shield ? withCounter(s, 'shield', -1) : { dmg: Math.max(0, s.dmg + n) };

export const dealDamage = (g: Game, id: string, n: number | 'all', amount: number): Mutation =>
  mutate(g, id, n, (s) => damagePatch(s, amount));

/* ---------- leaving ---------- */

export type Cause = 'die' | 'sac' | 'gone';

function tally(g: Game, s: Stack, n: number, cause: Cause): Game {
  const turn = { ...g.turn };
  if (cause !== 'gone' && isCreature(g, s)) turn.died += n;
  if (cause === 'sac') turn.sacrificed += n;
  return { ...g, turn };
}

export function remove(g: Game, id: string, n: number | 'all', cause: Cause): Game {
  const s = g.stacks.find((x) => x.id === id);
  if (!s) return g;
  const take = n === 'all' ? s.count : Math.min(n, s.count);
  const h = tally(g, s, take, cause);
  return settle(h, h.stacks.map((x) => (x.id === id ? { ...x, count: x.count - take } : x)));
}

function removeWhere(g: Game, pick: (s: Stack) => Cause | null): Game {
  let h = g;
  const keep: Stack[] = [];
  for (const s of g.stacks) {
    const cause = pick(s);
    if (cause) h = tally(h, s, s.count, cause);
    else keep.push(s);
  }
  return settle(h, keep);
}

/** State-based deaths, only ever run after the player confirms. */
export const buryDoomed = (g: Game): Game => removeWhere(g, (s) => (doomed(g, s) ? 'die' : null));

export type Wipe = 'destroy' | 'damage' | 'shrink' | 'exile' | 'sac';

export function wipe(g: Game, how: Wipe, x: number, pick: (s: Stack) => boolean): Game {
  const hit = (s: Stack) => !s.phased && pick(s);
  if (how === 'exile') return removeWhere(g, (s) => (hit(s) ? 'gone' : null));
  if (how === 'sac') return removeWhere(g, (s) => (hit(s) ? 'sac' : null));
  if (how === 'destroy') {
    const saved = (s: Stack) => stats(g, s).kw.includes('indestructible');
    const shielded = (s: Stack) => !saved(s) && !!s.counters.shield;
    const h = removeWhere(g, (s) => (hit(s) && !saved(s) && !shielded(s) ? 'die' : null));
    return mutateAll(h, (s) => hit(s) && shielded(s), (s) => withCounter(s, 'shield', -1));
  }
  const h = mutateAll(g, hit, (s) => (how === 'damage' ? damagePatch(s, x) : { tp: s.tp - x, tt: s.tt - x }));
  return buryDoomed(h);
}

/* ---------- turn ---------- */

export function untapStep(g: Game): Game {
  // Phasing happens before untapping (CR 502.1), so returning tokens untap as well.
  return { ...mutateAll({ ...g, combat: null }, () => true, (s) => ({ ...untapPatch(s), phased: false, sick: false, atk: null })) };
}

export function endTurn(g: Game): { game: Game; died: number } {
  const swept = removeWhere(g, (s) => (s.leave && !s.phased ? (s.leave === 'sac' ? 'sac' : 'gone') : null));
  const died = swept.turn.died - g.turn.died;
  const h = mutateAll(swept, () => true, () => ({ tp: 0, tt: 0, tkw: [], dmg: 0, atk: null, animated: false }));
  return { game: { ...h, combat: null, turn: { n: g.turn.n + 1, created: 0, died: 0, sacrificed: 0 } }, died };
}

/* ---------- combat ---------- */

export const startCombat = (g: Game, target = 0): Game => ({ ...g, combat: { id: uid(), phase: 'declare', target, losses: {} } });

export function toggleAttack(g: Game, id: string, n: number | 'all'): Mutation {
  const s = g.stacks.find((x) => x.id === id);
  if (!s || !g.combat) return { game: g, id };
  const target = g.combat.target;
  if (s.atk === target) return mutate(g, id, n, () => ({ atk: null }));
  if (s.atk === null && !canAttack(g, s)) return { game: g, id };
  return mutate(g, id, n, () => ({ atk: target }));
}

/** The same tokens with another answer to "whom do you attack". */
const siblingOf = (g: Game, s: Stack, atk: number | null) => g.stacks.find((x) => x.id !== s.id && x.atk === atk && mergeKey({ ...x, atk: null }) === mergeKey({ ...s, atk: null }));

/** What choosing a number for this stack is about: how many attack, out of how many that could. */
export function attackers(g: Game, id: string): { stack: Stack; n: number; all: number } | null {
  const s = g.stacks.find((x) => x.id === id);
  if (!s || !g.combat || (s.atk === null && !canAttack(g, s))) return null;
  // Those that stayed behind belong to the part that already attacks the same player.
  const stack = s.atk === null ? siblingOf(g, s, g.combat.target) ?? s : s;
  const n = stack.atk === null ? 0 : stack.count;
  return { stack, n, all: stack.atk === null ? stack.count : n + (siblingOf(g, stack, null)?.count ?? 0) };
}

/** Moves tokens between the attack and the rest, so that exactly n attack; 0 calls them all back. */
export function setAttackers(g: Game, id: string, n: number): Mutation {
  const now = attackers(g, id);
  if (!now) return { game: g, id };
  const { stack: s, all } = now, want = Math.max(0, Math.min(n, all));
  if (want === now.n) return { game: g, id: s.id };
  if (want === 0) return mutate(g, s.id, 'all', () => ({ atk: null }));
  // The attackers keep their place, so that the controls stay under the finger.
  const rest = s.atk === null ? undefined : siblingOf(g, s, null), atk = s.atk ?? g.combat!.target;
  const list = g.stacks.map((x) => (x === s ? { ...x, atk, count: want } : x === rest ? { ...x, count: all - want } : x)).filter((x) => x.count > 0);
  if (!rest && all > want) list.splice(g.stacks.indexOf(s) + 1, 0, { ...s, id: uid(), count: all - want, atk: null });
  return { game: settle(g, list), id: s.id };
}

export const attackWithAll = (g: Game): Game =>
  mutateAll(g, (s) => s.atk === null && canAttack(g, s), () => ({ atk: g.combat?.target ?? 0 }));

export const confirmAttack = (g: Game): Game => ({
  ...mutateAll(g, (s) => s.atk !== null && !stats(g, s).kw.includes('vigilance'), () => ({ tapped: true })),
  combat: { ...g.combat, phase: 'fight', target: g.combat?.target ?? 0, losses: {} },
});

export function markLoss(g: Game, id: string): Game {
  const s = g.stacks.find((x) => x.id === id);
  if (!s || !g.combat || s.atk === null) return g;
  const n = ((g.combat.losses[id] ?? 0) + 1) % (s.count + 1);
  return { ...g, combat: { ...g.combat, losses: { ...g.combat.losses, [id]: n } } };
}

export function cancelCombat(g: Game): Game {
  return { ...mutateAll({ ...g, combat: null }, (s) => s.atk !== null, () => ({ atk: null })) };
}

export function endCombat(g: Game): Game {
  let h = g;
  for (const [id, n] of Object.entries(g.combat?.losses ?? {})) if (n > 0) h = remove(h, id, n, 'die');
  h = removeWhere(h, (s) => (s.atk !== null && stats(h, s).kw.includes('decayed') ? 'sac' : null));
  return cancelCombat(h);
}

export function attackSummary(g: Game) {
  const by: Record<number, { power: number; bodies: number; flying: number; trample: number; infect: number }> = {};
  for (const s of g.stacks) {
    if (s.atk === null || s.phased) continue;
    const row = (by[s.atk] ??= { power: 0, bodies: 0, flying: 0, trample: 0, infect: 0 });
    const x = stats(g, s);
    const dmg = combatDamage(g, s) * s.count;
    if (x.kw.includes('infect')) row.infect += dmg;
    else row.power += dmg;
    row.bodies += s.count;
    if (x.kw.includes('flying')) row.flying += dmg;
    if (x.kw.includes('trample')) row.trample += dmg;
  }
  return by;
}

/* ---------- mass changes ---------- */

export const filterPick = (g: Game, f: Filter & { attacking?: boolean }) => (s: Stack) =>
  !s.phased && (!f.attacking || s.atk !== null) && matches(faceOf(g, s), isCreature(g, s), f, stats(g, s).kw);

/** CR 611.2c: a resolving pump only affects creatures present now, so it is stored on the stacks, not as an anthem. */
export const pumpAll = (g: Game, pick: (s: Stack) => boolean, p: number, t: number, kw: string[], drop: string[] = []): Game =>
  mutateAll(g, pick, (s) => ({ tp: s.tp + p, tt: s.tt + t, tkw: [...new Set([...s.tkw, ...kw])].filter((k) => !drop.includes(k)) }));

export interface Bonus { p: number; t: number; kw: string[] }

/** The until-end-of-turn bonus all picked tokens share. Uneven P/T counts as none, so nothing individual is lost. */
export function sharedBonus(g: Game, pick: (s: Stack) => boolean): Bonus {
  const list = g.stacks.filter(pick);
  if (!list.length) return { p: 0, t: 0, kw: [] };
  const [a] = list;
  const same = list.every((s) => s.tp === a.tp && s.tt === a.tt);
  return { p: same ? a.tp : 0, t: same ? a.tt : 0, kw: a.tkw.filter((k) => list.every((s) => s.tkw.includes(k))) };
}

export const countersOnAll = (g: Game, pick: (s: Stack) => boolean, kind: string, n: number): Game =>
  mutateAll(g, pick, (s) => withCounter(s, kind, modifiedCounters(g, s, kind, n)));

/* ---------- creating ---------- */

export interface CreateRequest {
  def: TokenDef;
  amount: number;
  print: Print | null;
  face: number;
  base: { p: number; t: number } | null;
  counters: Record<string, number>;
  tapped: boolean;
  attacking: boolean;
  haste: boolean;
  leave: Leave | null;
  fx: boolean;
  /** Player attacked by tokens that enter attacking. */
  target?: number;
  /** Final number typed in by the player, replacing the calculated one for the main token. */
  override?: number;
}

export interface PlanLine { def: TokenDef; count: number; main: boolean }
export interface Plan { lines: PlanLine[]; math: string | null; total: number }

export type FindToken = (name: string) => TokenDef | null;

const TRIO = ['Clue', 'Food', 'Treasure'];

export function planCreate(g: Game, r: CreateRequest, find: FindToken): Plan {
  const lines: PlanLine[] = [{ def: r.def, count: r.amount, main: true }];
  const steps: { op: '+' | 'x'; n: number }[] = [];
  const fx = r.fx ? g.effects.filter((e) => e.on) : [];
  const own = (l: PlanLine) => l.main && l.def.key === r.def.key;
  const face = (l: PlanLine) => l.def.faces[own(l) ? r.face : 0] ?? l.def.faces[0];
  const creature = (l: PlanLine) => /creature/i.test(face(l).type) || (own(l) && r.base !== null);
  const hit = (l: PlanLine, f: Filter) => matches(face(l), creature(l), f);
  const push = (name: string, count: number) => {
    const def = find(name);
    if (!def || count <= 0) return;
    const same = lines.find((l) => l.def.key === def.key);
    if (same) same.count += count;
    else lines.push({ def, count, main: false });
  };

  // Replacement effects in the order most favourable to the controller, who gets to choose it (CR 616.1).
  for (const e of fx) {
    if (e.kind === 'token' && e.op === '+') {
      const l = lines.find((x) => hit(x, e.filter));
      if (l) {
        l.count += (e.n ?? 1) * e.copies;
        if (l.main) steps.push({ op: '+', n: (e.n ?? 1) * e.copies });
      }
    }
  }
  const perEvent = fx.filter((e) => e.kind === 'extra' && e.extra?.per === 'event');
  perEvent.sort((a, b) => Object.keys(a.filter).length - Object.keys(b.filter).length);
  for (const e of perEvent) if (lines.some((l) => hit(l, e.filter))) push(e.extra!.name, e.copies);

  const trio = fx.filter((e) => e.kind === 'trio').reduce((n, e) => n + e.copies, 0);
  if (trio) {
    const hits = lines.filter((l) => TRIO.includes(face(l).name));
    const total = hits.reduce((n, l) => n + l.count, 0);
    if (total) {
      // Each further Manufactor turns every one of the three into three.
      const each = total * 3 ** (trio - 1);
      const main = hits.find((l) => l.main);
      if (main && each !== main.count) steps.push({ op: '+', n: each - main.count });
      for (const l of hits) l.count = 0;
      for (const name of TRIO) {
        const l = lines.find((x) => face(x).name === name);
        if (l) l.count = each;
        else push(name, each);
      }
    }
  }
  for (const e of fx) {
    if (e.kind !== 'extra' || e.extra?.per !== 'token') continue;
    for (let i = 0; i < e.copies; i++) {
      push(e.extra.name, lines.filter((l) => hit(l, e.filter)).reduce((n, l) => n + l.count, 0));
    }
  }
  // An event can only be swapped once, so the first active effect wins.
  const swap = fx.find((e) => e.kind === 'swap' && lines.some((l) => l.count > 0 && hit(l, e.filter)));
  const other = swap && find(swap.extra!.name);
  if (swap && other) for (const l of lines) if (hit(l, swap.filter)) l.def = other;
  for (const l of lines) {
    for (const e of fx) {
      if (e.kind !== 'token' || e.op !== 'x' || !hit(l, e.filter)) continue;
      const f = (e.n ?? 2) ** e.copies;
      l.count *= f;
      if (l.main) steps.push({ op: 'x', n: f });
    }
  }

  const main = lines.find((l) => l.main)!;
  if (r.override !== undefined) main.count = r.override;
  let math: string | null = null;
  if (steps.length) {
    math = `${r.amount}`;
    steps.forEach((s, i) => {
      const prevAdd = i > 0 && steps[i - 1].op === '+';
      if (s.op === 'x' && prevAdd) math = `(${math})`;
      math += s.op === '+' ? ` ${s.n < 0 ? '−' : '+'} ${Math.abs(s.n)}` : ` × ${s.n}`;
    });
    if (r.override === undefined) math += ` = ${main.count}`;
  }
  const kept = lines.filter((l) => l.count > 0);
  return { lines: kept, math, total: kept.reduce((n, l) => n + l.count, 0) };
}

export function create(g: Game, r: CreateRequest, plan: Plan): Game {
  const defs = { ...g.defs };
  const added: Stack[] = [];
  let entered = 0;
  const target = r.target ?? g.combat?.target ?? 0;
  const attacking = r.attacking ? target : null;
  for (const l of plan.lines) {
    defs[l.def.key] = l.def;
    // A swapped token (Divine Visitation) loses the set-up of the original.
    const own = l.main && l.def.key === r.def.key;
    let s = newStack(l.def.key, l.count, {
      print: own ? r.print : (l.def.prints[0] ?? null),
      face: own ? r.face : 0,
      base: own ? r.base : null,
      kw: own && r.haste ? ['haste'] : [],
      tapped: l.main && (r.tapped || r.attacking),
      atk: l.main ? attacking : null,
      leave: l.main ? r.leave : null,
    });
    const h = { ...g, defs };
    if (own) {
      const counters: Record<string, number> = {};
      for (const [k, n] of Object.entries(r.counters)) if (n > 0) counters[k] = r.fx ? modifiedCounters(h, s, k, n) : n;
      s = { ...s, counters };
    }
    if (isCreature(h, s)) entered += l.count;
    added.push(s);
  }
  let out: Game = {
    ...g,
    defs,
    combat: r.attacking && !g.combat ? { id: uid(), phase: 'fight', target, losses: {} } : g.combat,
    turn: { ...g.turn, created: g.turn.created + plan.total },
  };
  out = settle(out, [...g.stacks, ...added]);
  const etb = r.fx ? g.effects.filter((e) => e.on && e.kind === 'etb').reduce((n, e) => n + e.copies, 0) : 0;
  if (etb && entered) {
    const base = out;
    out = mutateAll(base, (s) => !s.phased && isCreature(base, s), (s) =>
      withCounter(s, PLUS, modifiedCounters(base, s, PLUS, 1) * etb * entered));
  }
  return out;
}

/** Populate and similar: copiable values only, so counters, pumps and granted keywords stay behind (CR 707.2). */
export function copyRequest(g: Game, s: Stack, amount: number): CreateRequest {
  return {
    def: g.defs[s.def], amount, print: s.print, face: s.face, base: null, counters: {}, tapped: false,
    attacking: false, haste: false, leave: null, fx: true,
  };
}
