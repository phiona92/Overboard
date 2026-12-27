import { ownCache } from '../src/data/library.ts';
import { describe, expect, it } from 'vitest';
import type { CreateRequest } from '../src/domain/board.ts';
import * as B from '../src/domain/board.ts';
import { parseDeck } from '../src/domain/deck.ts';
import { RAIL, RATIO, fitGrid } from '../src/domain/layout.ts';
import { PRESETS } from '../src/domain/presets.ts';
import { decodeBoard, encodeBoard, toView } from '../src/domain/share.ts';
import { attackPotential, canAttack, doomed, legendClash, parseKeywords, stats } from '../src/domain/tokens.ts';
import type { Game } from '../src/domain/types.ts';
import { MINUS, PLUS } from '../src/domain/types.ts';
import { IndexBuilder, cardDef, copyVariant, parseAnthem, tokenDefs } from '../src/data/convert.ts';
import type { SfCard } from '../src/data/convert.ts';
import { endsAbove, staleSize } from '../src/viewport.ts';
import { seedToken } from '../src/data/seed.ts';

const find = seedToken;
const req = (name: string, amount = 1, patch: Partial<CreateRequest> = {}): CreateRequest => ({
  def: find(name)!, amount, print: null, face: 0, base: null, counters: {}, tapped: false, attacking: false,
  haste: false, leave: null, fx: true, ...patch,
});
const make = (g: Game, r: CreateRequest) => B.create(g, r, B.planCreate(g, r, find));
const fx = (...names: string[]): Game => ({
  ...B.emptyGame(),
  effects: names.flatMap((n) => PRESETS.filter((p) => p.name === n)).map((p, i) => ({ ...p, id: `${i}`, on: true, copies: 1 })),
});
const pests = (n = 8) => make(B.emptyGame(), req('Pest', n));
const counts = (g: Game) => g.stacks.map((s) => s.count);
const pt = (g: Game, i = 0) => { const x = stats(g, g.stacks[i]); return `${x.p}/${x.t}`; };

describe('stacks', () => {
  it('splits by scope and merges back', () => {
    let g = pests();
    const m = B.setTapped(g, g.stacks[0].id, 3, true);
    expect(counts(m.game)).toEqual([5, 3]);
    g = B.setTapped(m.game, m.id, 'all', false).game;
    expect(counts(g)).toEqual([8]);
  });
  it('follows a part that merges into another stack', () => {
    const g = pests();
    const first = B.setTapped(g, g.stacks[0].id, 3, true);
    const second = B.setTapped(first.game, first.game.stacks[0].id, 2, true);
    expect(second.id).toBe(first.id);
    expect(counts(second.game)).toEqual([3, 5]);
  });
  it('keeps pinned stacks apart', () => {
    const g = pests();
    const m = B.mutate(g, g.stacks[0].id, 2, () => ({ pin: 'x' }));
    expect(counts(m.game)).toEqual([6, 2]);
  });
  it('cancels +1/+1 against -1/-1', () => {
    let g = pests(1);
    const id = g.stacks[0].id;
    g = B.addCounters(g, id, 'all', PLUS, 3).game;
    g = B.addCounters(g, id, 'all', MINUS, 5).game;
    expect(g.stacks[0].counters).toEqual({ [MINUS]: 2 });
    expect(doomed(g, g.stacks[0])).toBe('toughness');
  });
  it('setting base P/T keeps counters', () => {
    let g = make(B.emptyGame(), req('Fractal', 1, { counters: { [PLUS]: 4 } }));
    expect(pt(g)).toBe('4/4');
    g = B.mutate(g, g.stacks[0].id, 'all', () => ({ base: { p: 5, t: 5 } })).game;
    expect(pt(g)).toBe('9/9');
  });
});

describe('turn', () => {
  it('stun counters replace untapping, sickness wears off', () => {
    let g = make(B.emptyGame(), req('Pest', 1, { tapped: true, counters: { stun: 1 } }));
    g = B.untapStep(g);
    expect(g.stacks[0]).toMatchObject({ tapped: true, sick: false, counters: {} });
    expect(B.untapStep(g).stacks[0].tapped).toBe(false);
  });
  it('end of turn clears boosts and damage and sacrifices what must go', () => {
    let g = make(pests(2), req('Goblin', 3, { leave: 'sac' }));
    g = B.pumpAll(g, () => true, 3, 3, ['trample']);
    const r = B.endTurn(g);
    expect(r.died).toBe(3);
    expect(counts(r.game)).toEqual([2]);
    expect(pt(r.game)).toBe('1/1');
    expect(r.game.turn).toMatchObject({ n: 2, died: 0 });
  });
  it('phased-out tokens come back in the untap step', () => {
    const g = B.mutateAll(pests(), () => true, () => ({ phased: true, tapped: true }));
    expect(attackPotential(g)).toBe(0);
    expect(B.untapStep(g).stacks[0]).toMatchObject({ phased: false, tapped: false });
  });
});

describe('creating', () => {
  const plan = (g: Game, r: CreateRequest) => {
    const p = B.planCreate(g, r, find);
    return { math: p.math, ...Object.fromEntries(p.lines.map((l) => [l.def.faces[0].name, l.count])) };
  };
  it('doubles', () => expect(plan(fx('Parallel Lives'), req('Pest', 3))).toEqual({ math: '3 × 2 = 6', Pest: 6 }));
  it('triples creatures only', () => {
    expect(plan(fx('Ojer Taq, Deepest Foundation'), req('Pest', 2))).toMatchObject({ Pest: 6 });
    expect(plan(fx('Ojer Taq, Deepest Foundation'), req('Treasure', 2))).toEqual({ math: null, Treasure: 2 });
  });
  it('Manufactor makes the trio, and two make three of each', () => {
    expect(plan(fx('Academy Manufactor'), req('Treasure', 1))).toMatchObject({ Treasure: 1, Food: 1, Clue: 1 });
    const g = fx('Academy Manufactor');
    g.effects[0].copies = 2;
    expect(plan(g, req('Food', 1))).toMatchObject({ Treasure: 3, Food: 3, Clue: 3 });
  });
  it('Xorn before Manufactor before doubling', () =>
    expect(plan(fx('Xorn', 'Academy Manufactor', 'Parallel Lives'), req('Treasure', 1))).toMatchObject({ math: '(1 + 1) × 2 = 4', Treasure: 4, Food: 4, Clue: 4 }));
  it('Chatterfang adds as many squirrels, doubled as well', () =>
    expect(plan(fx('Chatterfang, Squirrel General', 'Parallel Lives'), req('Treasure', 2))).toMatchObject({ Treasure: 4, Squirrel: 4 }));
  it('Divine Visitation swaps creatures', () =>
    expect(plan(fx('Divine Visitation'), req('Pest', 3))).toMatchObject({ Angel: 3 }));
  it('override wins', () => {
    const p = B.planCreate(fx('Parallel Lives'), req('Pest', 3, { override: 5 }), find);
    expect(p.total).toBe(5);
  });
  it('counters it enters with are modified', () => {
    const g = make(fx('Hardened Scales', 'Branching Evolution'), req('Fractal', 1, { counters: { [PLUS]: 2 } }));
    expect(pt(g)).toBe('6/6');
  });
  it("Cathars' Crusade counts every entering creature", () => {
    const g = make({ ...pests(1), effects: fx("Cathars' Crusade").effects }, req('Goblin', 2));
    expect([pt(g, 0), pt(g, 1)]).toEqual(['3/3', '3/3']);
  });
  it('copies take copiable values only', () => {
    let g = pests(1);
    g = B.addCounters(g, g.stacks[0].id, 'all', PLUS, 2).game;
    g = make(g, B.copyRequest(g, g.stacks[0], 1));
    expect([pt(g, 0), pt(g, 1)]).toEqual(['3/3', '1/1']);
  });
});

describe('combat', () => {
  it('sick, tapped and defending tokens do not count, haste does', () => {
    let g = pests(4);
    expect(attackPotential(g)).toBe(0);
    g = B.untapStep(g);
    expect(attackPotential(g)).toBe(4);
    g = make(g, req('Goblin', 2, { haste: true }));
    expect(attackPotential(g)).toBe(6);
    expect(canAttack(g, { ...g.stacks[0], tapped: true })).toBe(false);
  });
  it('taps attackers except vigilant ones, then applies losses', () => {
    let g = B.untapStep(make(pests(4), req('Knight', 1)));
    g = B.confirmAttack(B.attackWithAll(B.startCombat(g)));
    expect(g.stacks.map((s) => s.tapped)).toEqual([true, false]);
    g = B.markLoss(B.markLoss(g, g.stacks[0].id), g.stacks[0].id);
    g = B.endCombat(g);
    expect(counts(g)).toEqual([2, 1]);
    expect(g.turn.died).toBe(2);
    expect(g.combat).toBeNull();
  });
});

describe('mass effects', () => {
  it('destroy respects indestructible and shield counters', () => {
    let g = pests(3);
    const a = B.addCounters(g, g.stacks[0].id, 1, 'shield', 1);
    const b = B.mutate(a.game, a.game.stacks[0].id, 1, () => ({ kw: ['indestructible'] }));
    g = B.wipe(b.game, 'destroy', 0, () => true);
    expect(counts(g).reduce((x, y) => x + y)).toBe(2);
    expect(g.turn.died).toBe(1);
    expect(g.stacks.every((s) => !s.counters.shield)).toBe(true);
  });
  it('exile is not dying, resources are not creatures', () => {
    expect(B.wipe(pests(), 'exile', 0, () => true).turn.died).toBe(0);
    const g = make(B.emptyGame(), req('Treasure', 2));
    expect(B.remove(g, g.stacks[0].id, 1, 'sac').turn).toMatchObject({ died: 0, sacrificed: 1 });
  });
  it('reads back the shared bonus and can take it away again', () => {
    let g = make(pests(2), req('Goblin', 1));
    const all = () => true;
    g = B.pumpAll(g, all, 3, 3, ['flying', 'trample']);
    expect(B.sharedBonus(g, all)).toEqual({ p: 3, t: 3, kw: ['flying', 'trample'] });
    g = B.mutate(g, g.stacks[0].id, 'all', (s) => ({ tp: s.tp + 2 })).game;
    expect(B.sharedBonus(g, all)).toEqual({ p: 0, t: 0, kw: ['flying', 'trample'] });
    g = B.pumpAll(g, all, 0, 0, [], ['flying']);
    expect(g.stacks.map((s) => [s.tp, s.tkw])).toEqual([[5, ['trample']], [3, ['trample']]]);
    expect(B.sharedBonus(B.endTurn(g).game, all)).toEqual({ p: 0, t: 0, kw: [] });
  });
  it('proliferates each kind', () => {
    const g = make(fx('Winding Constrictor'), req('Pest', 2, { fx: false, counters: { [PLUS]: 1, stun: 1 } }));
    expect(B.proliferate(g).stacks[0].counters).toEqual({ [PLUS]: 3, stun: 3 });
  });
  it('constructs count artifacts on the board and on paper', () => {
    const g = make(make({ ...B.emptyGame(), offboard: { creature: 0, artifact: 3 } }, req('Construct')), req('Treasure', 2));
    expect(pt(g)).toBe('6/6');
  });
});

describe('text', () => {
  it('reads only its own keywords', () => {
    expect(parseKeywords("Flying, vigilance\nCreatures you control have haste.\nDecayed (This creature can't block.)")).toEqual(['flying', 'vigilance', 'decayed']);
  });
  it('parses decklists', () => {
    expect(parseDeck("Commander\n1 Krenko, Mob Boss (DDT) 52 *F*\n\n1x Doubling Season [2X2]\n// lands\nSB: 1 Xorn\n12 Forest\nJötun Grunt\n1 Fire // Ice #red")).toEqual(
      ['Krenko, Mob Boss', 'Doubling Season', 'Xorn', 'Forest', 'Jötun Grunt', 'Fire // Ice']);
  });
});

describe('Scryfall conversion', () => {
  const dfc = (a: object, b: object): SfCard => ({
    id: 'ab', set: 'tx', collector_number: '1', layout: 'double_faced_token', oracle_id: 'o', name: 'x',
    card_faces: [a, b] as never,
  });
  const pest = { name: 'Pest', type_line: 'Token Creature — Pest', power: '1', toughness: '1', colors: ['B'], oracle_text: '' };
  const food = { name: 'Food', type_line: 'Token Artifact — Food', oracle_text: 'x', colors: [] };
  it('splits unrelated sides and remembers which side is which', () => {
    const d = tokenDefs(dfc(pest, food));
    expect(d.map((x) => [x.faces[0].name, x.faces[0].type, !!x.prints[0].back])).toEqual([['Pest', 'Creature — Pest', false], ['Food', 'Artifact — Food', true]]);
  });
  it('keeps transforming tokens together', () => {
    const inc = { name: 'Incubator', type_line: 'Token Artifact — Incubator', oracle_text: '{2}: Transform this token.', colors: [] };
    const d = tokenDefs(dfc({ ...pest, name: 'Phyrexian' }, inc));
    expect(d).toHaveLength(1);
    expect(d[0].faces.map((f) => f.name)).toEqual(['Incubator', 'Phyrexian']);
    expect(d[0].prints[0].back).toBe(true);
  });
  it('credits a card only with the side it names', () => {
    const b = new IndexBuilder();
    b.addCard(dfc(pest, food));
    b.addSource({ id: 'c', name: 'Pest Summoning', set: 's', collector_number: '1', layout: 'normal', oracle_text: 'Create two Pest tokens.', all_parts: [{ id: 'ab', component: 'token', name: 'x', type_line: 'Token' }] });
    expect(b.sources['Pest Summoning'].map((i) => b.tokens[i].faces[0].name)).toEqual(['Pest']);
  });
});

describe('sharing', () => {
  it('survives the link, also for ids that end in b', async () => {
    const id = 'b8e8c3b4-3b8d-48a4-b427-a2b8ac3e2f8b';
    const print = (back: boolean) => ({ id, set: 'x', cn: '1', artist: '', ...(back ? { back, old: true } : {}) });
    let g = make(B.emptyGame(), req('Pest', 3, { print: print(false), tapped: true }));
    g = make(g, req('Treasure', 2, { print: print(true) }));
    const { tiles } = await decodeBoard(await encodeBoard(g));
    expect(tiles[0]).toMatchObject({ name: 'Pest', count: 3, pt: [1, 1], tapped: true, sick: true });
    expect(tiles.map((x) => x.img?.split('/')[4])).toEqual(['front', 'back']);
    expect(tiles.map((x) => x.old)).toEqual([false, true]);
    expect(tiles.map((x) => x.pt)).toEqual([[1, 1], null]);
  });
});

describe('tile view', () => {
  it('colours only what differs from the base it came with', () => {
    let g = make(B.emptyGame(), req('Dragon', 1, { base: { p: 1, t: 1 } }));
    const id = g.stacks[0].id;
    expect(toView(g, id)).toMatchObject({ pt: [1, 1], mod: [0, 0], origin: { copy: false, base: [1, 1] } });
    g = B.mutate(g, id, 'all', () => ({ tp: 2, tt: -1 })).game;
    expect(toView(g, id).mod).toEqual([1, -1]);
  });
});

describe('card copies', () => {
  const miirym = cardDef({ id: 'mi', name: 'Miirym', set: 'clb', collector_number: '1', layout: 'normal', oracle_id: 'mm', type_line: 'Legendary Creature — Dragon Spirit', power: '6', toughness: '6', colors: ['G'], oracle_text: 'Flying' });
  const copy = (d: typeof miirym, n: number) => make(B.emptyGame(), { ...req('Pest', n), def: d });
  it('warns about the legend rule unless the copy is not legendary', () => {
    expect([...legendClash(copy(miirym, 2))]).toEqual(['Miirym']);
    const v = copyVariant(miirym, { nonlegendary: true, addTypes: 'zombie artifact', color: 'B' });
    expect(v.faces[0]).toMatchObject({ type: 'Artifact Creature — Dragon Spirit zombie', colors: ['B'] });
    expect(legendClash(copy(v, 2)).size).toBe(0);
    const g = copy(v, 1);
    expect(toView(g, g.stacks[0].id).origin).toEqual({ copy: true, base: null, change: { nonlegendary: true, addTypes: 'zombie artifact', color: 'B' } });
    expect(miirym.faces[0].type).toBe('Legendary Creature — Dragon Spirit');
  });
});

describe('anthems', () => {
  const types = new Set(['Elf', 'Elemental', 'Zombie', 'Faerie']);
  it('reads lords and tribal bonuses', () => {
    expect(parseAnthem('Other Elves you control get +1/+1.', types)).toEqual({ p: 1, t: 1, sub: ['Elf'] });
    expect(parseAnthem('Creature tokens you control get +1/+1 and have vigilance.', types)).toEqual({ p: 1, t: 1, kw: ['vigilance'] });
    expect(parseAnthem('White creatures you control get +2/+2.', types)).toEqual({ p: 2, t: 2, color: 'W' });
    expect(parseAnthem('Attacking creatures you control get +1/+0.', types)).toBeNull();
    expect(parseAnthem('Whenever you attack, creatures you control get +1/+1 until end of turn.', types)).toBeNull();
  });
  it('Vizier of Remedies takes one -1/-1 counter away', () => {
    const g = make({ ...fx('Vizier of Remedies') }, req('Beast'));
    expect(B.addCounters(g, g.stacks[0].id, 'all', MINUS, 1).game.stacks[0].counters).toEqual({});
    expect(B.addCounters(g, g.stacks[0].id, 'all', MINUS, 3).game.stacks[0].counters).toEqual({ [MINUS]: 2 });
  });
});

describe('grid', () => {
  it('shows rails on a tablet up to a point, then drops them', () => {
    expect(fitGrid(3, 1100, 640).rail).toBe(true);
    expect(fitGrid(16, 1100, 640).rail).toBe(false);
    expect(fitGrid(80, 380, 600).scroll).toBe(true);
  });
  it('always fills one direction, so turning the tablet shows', () => {
    for (const [w, h] of [[1338, 816], [996, 1232], [2532, 1300]]) {
      const g = fitGrid(1, w, h);
      const width = g.cardH * RATIO + RAIL;
      expect(Math.max(width / w, g.cardH / h)).toBeCloseTo(1, 5);
    }
  });
  it('keeps room for notes without overflowing', () => {
    for (const n of [1, 3, 7, 16]) {
      const g = fitGrid(n, 1100, 640, { notes: true });
      const rows = Math.ceil(n / g.cols);
      expect(rows * (g.cardH + g.foot) + (rows - 1) * 18).toBeLessThanOrEqual(640.01);
    }
  });
});

describe('stale viewport of Chrome on the iPad', () => {
  const at = (layoutW: number, layoutH: number, innerW: number, portrait: boolean | null) =>
    staleSize({ layoutW, layoutH, innerW, screenA: 954, screenB: 1373, portrait });
  it('corrects a page kept in the other orientation', () => {
    expect(at(1373, 816, 954, true)).toEqual({ w: 954, h: 1235 });
    expect(at(1373, 816, 954, null)).toEqual({ w: 954, h: 1235 });
    expect(at(954, 1235, 1373, false)).toEqual({ w: 1373, h: 816 });
  });
  it('leaves healthy and smaller windows alone', () => {
    expect(at(954, 1235, 954, true)).toBeNull();
    expect(at(1373, 816, 1373, false)).toBeNull();
    expect(at(954, 816, 954, false)).toBeNull();
    expect(at(700, 900, 700, true)).toBeNull();
  });
});

describe('clearing the cache', () => {
  it('leaves other apps on the same address alone', () => {
    const scope = 'https://example.org/Overboard/';
    expect(['card-images', `workbox-precache-v2-${scope}`].every((k) => ownCache(k, scope))).toBe(true);
    expect(['manahoard-images', 'manahoard-catalog', 'manahoard-precache-v2-https://example.org/Manahoard/', 'workbox-precache-v2-https://example.org/Other/'].some((k) => ownCache(k, scope))).toBe(false);
  });
});

describe('bottom edge of an installed iPhone app', () => {
  const at = (innerW: number, innerH: number, inset: number) => endsAbove({ innerW, innerH, screenA: 402, screenB: 874, inset });
  it('notices a page that already ends above the home indicator', () => expect(at(402, 778, 34)).toBe(true));
  it('keeps the distance on a page that reaches the bottom', () => {
    expect(at(402, 874, 34)).toBe(false);
    expect(at(402, 812, 34)).toBe(false);
    expect(at(874, 402, 21)).toBe(false);
  });
  it('has nothing to do without an inset', () => expect(at(402, 778, 0)).toBe(false));
});
