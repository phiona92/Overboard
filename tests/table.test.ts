import { beforeEach, describe, expect, it } from 'vitest';
import * as B from '../src/domain/board.ts';
import { areaOf, hubGap, hubPlace, seatPlaces, seenFrom, shapesFor } from '../src/domain/seats.ts';
import * as T from '../src/domain/table.ts';
import type { Table } from '../src/domain/table.ts';
import type { Game } from '../src/domain/types.ts';
import { seedToken } from '../src/data/seed.ts';
import * as S from '../src/store.ts';

function pests(n: number, g: Game = B.emptyGame()): Game {
  const r = { def: seedToken('Pest')!, amount: n, print: null, face: 0, base: null, counters: {}, tapped: false, attacking: false, haste: true, leave: null, fx: true };
  return B.create(g, r, B.planCreate(g, r, seedToken));
}
const tableOf = (n: number, count = 8): Table => {
  const t = { ...T.newTable(n), on: { life: true, cmd: true, poison: true } };
  return { ...t, seats: t.seats.map((s) => ({ ...s, game: pests(count) })) };
};
const now = () => S.useTable.getState().table;
const load = (t: Table) => {
  S.useTable.setState({ table: t, past: t.seats.map(() => []), future: t.seats.map(() => []) });
  S.useUi.setState({ seats: t.seats.map(() => ({ dialog: null, selected: null, scope: {}, toast: null, field: null, last: null })), ask: false });
};
/** Seat "by" sends n of its first stack at seat "to". */
function attack(by: number, to: number, n: number) {
  S.act(by, 'attack', (g) => { const c = B.startCombat(g, to); return B.toggleAttack(c, c.stacks[0].id, n).game; });
  S.act(by, 'confirm', B.confirmAttack);
}

describe('sending a part of a stack', () => {
  it('moves tokens in and out of the attack', () => {
    let g = B.startCombat(pests(8), 1), id = g.stacks[0].id;
    const sent = () => g.stacks.filter((s) => s.atk === 1).reduce((a, s) => a + s.count, 0);
    const set = (n: number) => { const m = B.setAttackers(g, id, n); g = m.game; id = m.id; };
    for (const n of [3, 5, 8, 1, 0, 4, 99]) {
      set(n);
      expect([sent(), g.stacks.reduce((a, s) => a + s.count, 0)]).toEqual([Math.min(n, 8), 8]);
      expect(B.attackers(g, id)).toMatchObject({ n: Math.min(n, 8), all: 8 });
    }
    expect(g.stacks).toHaveLength(1);
  });
  it('keeps the attackers in their place', () => {
    const g = B.startCombat(pests(8), 1), m = B.setAttackers(g, g.stacks[0].id, 1);
    expect(m.game.stacks.map((s) => [s.atk, s.count])).toEqual([[1, 1], [null, 7]]);
    expect(m.game.stacks[0].id).toBe(m.id);
    expect(B.setAttackers(m.game, m.id, 0).game.stacks.map((s) => s.count)).toEqual([8]);
  });
  it('sees both parts of a stack as one choice, and leaves other attacks alone', () => {
    let g = B.startCombat(pests(8), 1);
    g = B.setAttackers(g, g.stacks[0].id, 3).game;
    const rest = () => g.stacks.find((s) => s.atk === null)!.id;
    expect(B.attackers(g, rest())).toMatchObject({ n: 3, all: 8 });
    g = { ...g, combat: { ...g.combat!, target: 2 } };
    expect(B.attackers(g, rest())).toMatchObject({ n: 0, all: 5 });
    g = B.setAttackers(g, rest(), 2).game;
    expect(g.stacks.map((s) => [s.atk, s.count]).sort()).toEqual([[null, 3], [1, 3], [2, 2]].sort());
  });
  it('offers no choice for tokens that cannot attack', () => {
    const g = B.startCombat(pests(4), 1);
    expect(B.attackers(B.setTapped(g, g.stacks[0].id, 'all', true).game, g.stacks[0].id)).toBeNull();
  });
});

describe('life and counters', () => {
  const s = T.newSeat(0);
  it('takes commander damage off the life total, and gives it back', () => {
    const hit = T.addCommander(s, 2, 7);
    expect([hit.life, hit.cmd[2]]).toEqual([33, 7]);
    const back = T.addCommander(hit, 2, -10);
    expect([back.life, back.cmd[2]]).toEqual([40, 0]);
  });
  it('knows when a game is lost, for what is switched on', () => {
    const t = tableOf(4);
    expect(T.lost(t, T.addLife(s, -40))).toBe('life');
    expect(T.lost(t, T.addCounter(s, 'poison', 10))).toBe('poison');
    expect(T.lost(t, T.addCommander(T.addCommander(s, 1, 20), 2, 10))).toBeNull();
    expect(T.lost(t, T.addCommander(s, 1, 21))).toBe('cmd');
    expect(T.lost({ ...t, on: {} }, T.addLife(s, -40))).toBeNull();
    expect(T.lost(t, { ...T.addLife(s, -40), stays: true })).toBeNull();
  });
  it('keeps counters within their limits', () => {
    expect(T.addCounter(s, 'speed', 9).counters.speed).toBe(4);
    expect(T.addCounter(s, 'poison', -1)).toBe(s);
  });
  it('switches life on together with commander damage', () => {
    const t = T.setFeature(T.newTable(2), 'cmd', true);
    expect(t.on.life).toBe(true);
    expect(T.setFeature(t, 'life', false).on.cmd).toBe(false);
  });
});

describe('attacks between seats', () => {
  beforeEach(() => load(tableOf(4)));
  it('announces damage and follows later changes', () => {
    attack(0, 2, 5);
    expect(now().seats[2].hits.map(T.hitTotal)).toEqual([5]);
    S.act(0, 'pump', (g) => B.pumpAll(g, (s) => s.atk !== null, 1, 1, []));
    expect(now().seats[2].hits.map(T.hitTotal)).toEqual([10]);
    expect(now().seats[1].hits).toEqual([]);
  });
  it('takes damage once, corrected for blocks', () => {
    attack(0, 2, 5);
    const { id } = now().seats[2].hits[0];
    S.setTable((t) => T.setAdjust(t, 2, id, -2));
    S.settleHit(2, id, true, 'took');
    expect([now().seats[2].life, now().seats[2].hits.length]).toEqual([37, 0]);
    S.act(0, 'pump', (g) => B.pumpAll(g, (s) => s.atk !== null, 1, 1, []));
    expect(now().seats[2].hits).toEqual([]);
    S.undo(2);
    expect([now().seats[2].life, now().seats[2].hits.length]).toEqual([40, 1]);
    S.redo(2);
    expect([now().seats[2].life, now().seats[2].hits.length]).toEqual([37, 0]);
  });
  it('gives poison for infect instead of life loss', () => {
    S.act(0, 'infect', (g) => B.pumpAll(g, () => true, 0, 0, ['infect']));
    attack(0, 1, 4);
    S.settleHit(1, now().seats[1].hits[0].id, true, 'took');
    expect([now().seats[1].life, now().seats[1].counters.poison]).toEqual([40, 4]);
  });
  it('waves damage off, or calls the whole attack off', () => {
    attack(0, 1, 4);
    S.settleHit(1, now().seats[1].hits[0].id, false, 'dropped');
    expect(now().seats[1].life).toBe(40);
    attack(3, 1, 2);
    S.cancelAttack(3, 'off');
    expect(now().seats[1].hits).toEqual([]);
    S.undo(3);
    expect(now().seats[1].hits.map((h) => h.by)).toEqual([3]);
  });
  it('undo of the attack takes only that attack back', () => {
    attack(0, 2, 5);
    attack(1, 2, 3);
    S.undo(0);
    expect(now().seats[2].hits.map((h) => h.by)).toEqual([1]);
    S.redo(0);
    expect(now().seats[2].hits.map((h) => h.by).sort()).toEqual([0, 1]);
  });
});

describe('turns', () => {
  beforeEach(() => load(tableOf(4)));
  it('goes around, untaps who is next and counts rounds', () => {
    S.act(1, 'tap', (g) => B.setTapped(g, g.stacks[0].id, 'all', true).game);
    S.act(2, 'tap', (g) => B.setTapped(g, g.stacks[0].id, 'all', true).game);
    S.endTurn('end');
    expect([now().active, now().turn]).toEqual([1, 1]);
    expect(now().seats[1].game.stacks[0].tapped).toBe(false);
    expect(now().seats[2].game.stacks[0].tapped).toBe(true);
    for (let i = 0; i < 3; i++) S.endTurn('end');
    expect([now().active, now().turn]).toEqual([0, 2]);
  });
  it('takes or drops open damage first', () => {
    attack(0, 1, 5);
    S.endTurn('end', 'take');
    expect([now().seats[1].life, now().seats[1].hits.length]).toEqual([35, 0]);
    load(tableOf(2));
    attack(0, 1, 5);
    S.endTurn('end', 'drop');
    expect([now().seats[1].life, now().seats[1].hits.length]).toEqual([40, 0]);
  });
  it('comes back as a whole, damage included', () => {
    attack(0, 1, 5);
    const before = now();
    S.endTurn('end', 'take');
    const after = now();
    S.undo(0);
    // Seats 2 and 3 are not part of the step; only their tally for the turn starts over.
    const tally = (t: Table) => ({ ...t, seats: t.seats.map((s, i) => (i < 2 ? s : { ...s, game: { ...s.game, turn: null } })) });
    expect(tally(now())).toEqual(tally(before));
    S.redo(0);
    expect(now().seats.map((s) => [s.life, s.hits.length])).toEqual(after.seats.map((s) => [s.life, s.hits.length]));
    expect(now().active).toBe(1);
  });
  it('leaves the history of others alone', () => {
    S.act(3, 'tap', (g) => B.setTapped(g, g.stacks[0].id, 'all', true).game);
    S.endTurn('end');
    expect(S.useTable.getState().past[3].map((e) => e.label)).toEqual(['tap']);
  });
  it('keeps what another seat has done since', () => {
    S.endTurn('end');
    S.act(1, 'tap', (g) => B.setTapped(g, g.stacks[0].id, 'all', true).game);
    S.undo(0);
    expect(now().seats[1].game.stacks[0].tapped).toBe(true);
  });
  it('skips whoever has left and passes the crown on', () => {
    S.setTable((t) => ({ ...t, monarch: 1 }));
    attack(1, 2, 3);
    S.leaveGame(1, 'left');
    expect([now().monarch, now().seats[1].game.stacks.length, now().seats[2].hits.length]).toEqual([0, 0, 0]);
    S.endTurn('end');
    expect(now().active).toBe(2);
    S.undo(2); S.undo(1);
    expect([now().monarch, now().seats[1].out, now().seats[2].hits.length]).toEqual([1, false, 1]);
  });
  it('lets a lone player untap at once', () => {
    load(tableOf(1));
    S.act(0, 'tap', (g) => B.setTapped(g, g.stacks[0].id, 'all', true).game);
    S.endTurn('end');
    expect(now().turn).toBe(2);
  });
});

describe('history', () => {
  beforeEach(() => load(tableOf(2)));
  it('is separate for each seat', () => {
    S.act(0, 'more', (g) => pests(1, g));
    S.act(1, 'more', (g) => pests(2, g));
    S.undo(0);
    expect(now().seats.map((s) => s.game.stacks.reduce((a, x) => a + x.count, 0))).toEqual([8, 10]);
  });
  it('joins quick changes of one kind', () => {
    for (let i = 0; i < 4; i++) S.actSeat(0, 'life', (s) => T.addLife(s, -1), { streak: 'life' });
    expect(S.useTable.getState().past[0]).toHaveLength(1);
    S.undo(0);
    expect(now().seats[0].life).toBe(40);
  });
  it('can bring a cleared table back', () => {
    const before = now();
    const seats = [0, 1, 2].map((i) => ({ name: `P${i}`, color: i, deck: null }));
    S.startTable({ shape: 'pair', start: 30, on: { life: true }, seats }, { fresh: true, keepEffects: false, first: 1 }, 'new');
    expect([now().seats.length, now().active, now().seats[2].life, now().seats[0].game.stacks.length]).toEqual([3, 1, 30, 0]);
    S.undo(0);
    expect(now()).toEqual(before);
  });
  it('can change the seats and keep the boards', () => {
    const seats = [0, 1, 2, 3].map((i) => ({ name: '', color: i, deck: null }));
    S.startTable({ shape: 'cross', start: 40, on: {}, seats }, { fresh: false, keepEffects: true, first: 0 }, 'seats');
    expect(now().seats.map((s) => s.game.stacks.length)).toEqual([1, 1, 0, 0]);
  });
});

describe('saved games', () => {
  it('reads a board from before there were seats', () => {
    const { table, past } = S.fromGame(pests(6), [{ game: pests(5), label: 'x', at: 1 }], { recent: [seedToken('Pest')!], activeDeck: 'd' });
    expect([table.seats.length, table.seats[0].deck, table.seats[0].recent.length, table.seats[0].game.stacks[0].count, past[0].length]).toEqual([1, 'd', 1, 6, 1]);
  });
  it('reads a backup of either version', () => {
    load(tableOf(3));
    const text = S.exportAll();
    load(tableOf(1));
    S.importAll(text);
    expect(now().seats).toHaveLength(3);
    S.importAll(JSON.stringify({ app: 'token-board', v: 1, game: pests(6), prefs: { theme: 'dark', decks: [], favourites: [], opponents: ['', '', ''], recent: [], activeDeck: null } }));
    expect([now().seats.length, now().seats[0].game.stacks[0].count]).toEqual([1, 6]);
    expect(() => S.importAll('{"app":"other"}')).toThrow();
  });
});

describe('seats around the screen', () => {
  const all = [1, 2, 3, 4].flatMap((n) => shapesFor(n).map((shape) => ({ n, shape })));
  it.each(all)('$n players, $shape: covers the screen without overlap', ({ n, shape }) => {
    for (const [W, H] of [[1180, 820], [820, 1180], [1920, 1080]]) {
      const places = seatPlaces(n, shape, W, H), a = places.map(areaOf);
      expect(places).toHaveLength(n);
      const sum = a.reduce((x, p) => x + p.w * p.h, 0);
      expect(sum / (W * H)).toBeGreaterThan(0.98);
      a.forEach((p, i) => a.slice(i + 1).forEach((q) => expect(p.x + p.w <= q.x || q.x + q.w <= p.x || p.y + p.h <= q.y || q.y + q.h <= p.y).toBe(true)));
      if (n > 1) for (let i = 0; i < n; i++) { const h = hubPlace(n, shape, places, i, W, H); places.forEach((p) => hubGap(p, h)); expect(h.x).toBeGreaterThan(0); }
    }
  });
  it('sees the others from where a player sits', () => {
    const p = seatPlaces(4, 'cross', 1180, 820);
    expect(seenFrom(p[0], p[1]).x).toBeLessThan(0);
    expect(seenFrom(p[2], p[1]).x).toBeGreaterThan(0);
    expect(seenFrom(p[1], p[3]).y).toBeLessThan(0);
  });
});
