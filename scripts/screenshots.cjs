/**
 * Takes the README screenshots into docs/screenshots. They only show invented tokens drawn by the app
 * itself, never card images or rules text, so they can be shared freely. Requests to Scryfall are blocked.
 *   npm run build && npm run preview    in one terminal
 *   node scripts/screenshots.cjs        in another; needs Playwright with Chromium
 */
const { chromium } = require('playwright');

const url = process.env.APP_URL ?? 'http://localhost:4173/';
const def = (key, name, type, pt, colors, text = '') => ({
  key: `custom-${key}`, kind: 'custom', prints: [], oids: [],
  faces: [{ name, type, p: pt?.[0] ?? null, t: pt?.[1] ?? null, text, colors: [...colors] }],
});
const defs = [
  def('fox', 'Moss Fox', 'Creature — Fox', ['1', '1'], 'G'),
  def('crane', 'Paper Crane', 'Creature — Origami', ['2', '1'], 'U', 'Flying'),
  def('beetle', 'Teapot Beetle', 'Creature — Gadget', ['3', '3'], ''),
  def('ember', 'Ember Imp', 'Creature — Spark', ['1', '1'], 'R', 'Haste'),
  def('lamb', 'Cloud Lamb', 'Creature — Weather', ['0', '2'], 'W', 'Flying'),
  def('acorn', 'Acorn', 'Artifact — Snack', null, ''),
  def('ticket', 'Ticket', 'Artifact — Paper', null, ''),
];
let n = 0;
const stack = (key, count, patch = {}) => ({
  id: `s${n++}`, def: `custom-${key}`, print: null, face: 0, count, tapped: false, sick: false, base: null, counters: {}, tp: 0, tt: 0,
  tkw: [], kw: [], dmg: 0, atk: null, leave: null, animated: false, phased: false, pin: null, ...patch,
});
const game = (stacks, extra = {}) => ({
  game: {
    defs: Object.fromEntries(defs.map((d) => [d.key, d])), stacks, combat: null, offboard: { creature: 0, artifact: 0 },
    effects: [{ id: 'e', name: 'Foxes', on: true, copies: 1, kind: 'anthem', filter: { type: 'creature', sub: ['Fox'] }, p: 1, t: 1 }],
    turn: { n: 5, created: 6, died: 2, sacrificed: 1 }, ...extra,
  },
  past: [], future: [],
});
const chips = () => [stack('acorn', 7), stack('ticket', 3)];
const table = () => [
  stack('fox', 5), stack('fox', 3, { tapped: true }), stack('crane', 4, { counters: { '+1/+1': 2 } }),
  stack('beetle', 1, { counters: { '+1/+1': 1, shield: 1 } }), stack('ember', 6, { sick: true }), stack('lamb', 2, { tkw: ['lifelink'] }), ...chips(),
];
const seat = (name, color, life, stacks, extra = {}) => ({ name, color, deck: null, recent: [], game: game(stacks, { effects: [] }).game, life, counters: {}, cmd: {}, hits: [], out: false, stays: false, ...extra });
const four = () => {
  const attack = { id: 'c1', phase: 'fight', target: 1, losses: {} };
  const seats = [
    seat('Robin', 0, 31, [stack('fox', 5, { atk: 1, tapped: true }), stack('fox', 3), stack('beetle', 2, { counters: { '+1/+1': 1 } }), ...chips()], { cmd: { 1: 7 } }),
    seat('Kim', 2, 36, [stack('crane', 4, { counters: { '+1/+1': 2 } }), stack('lamb', 6), stack('acorn', 4)], { hits: [{ id: 'c1', by: 0, damage: 5, infect: 0, bodies: 5, flying: 0, trample: 0, adj: 0 }] }),
    seat('Sam', 5, 18, [stack('ember', 9), stack('beetle', 3), stack('crane', 2, { tapped: true }), stack('ticket', 7)], { counters: { poison: 4 }, cmd: { 0: 12 } }),
    seat('Alex', 1, 27, [stack('lamb', 8), stack('fox', 2), stack('acorn', 2)]),
  ];
  seats[0].game.combat = attack;
  return { table: { shape: 'pair', seats, turn: 5, active: 0, first: 0, start: 40, on: { life: true, cmd: true, poison: true }, monarch: null, initiative: null, day: null, done: [] }, past: [[], [], [], []] };
};
const prefs = (theme) => ({ theme, lang: 'en', awake: false, opponents: ['Robin', 'Kim', 'Sam'], favourites: [], recent: defs.slice(0, 5), decks: [], activeDeck: null });

const shots = [
  { name: 'four-players', theme: 'light', size: [1366, 1000], table: four() },
  { name: 'board-light', theme: 'light', size: [1180, 800], state: game(table()) },
  { name: 'board-oled', theme: 'oled', size: [1180, 800], state: game(table()) },
  {
    name: 'attack', theme: 'dark', size: [1180, 800],
    state: game([stack('fox', 5, { atk: 0 }), stack('crane', 4, { counters: { '+1/+1': 2 }, atk: 1 }), stack('beetle', 1), ...chips()], { combat: { phase: 'declare', target: 1, losses: {} } }),
  },
  { name: 'whole-board', theme: 'light', size: [1180, 800], state: game(table()), then: (p) => p.getByRole('button', { name: 'Whole board' }).click() },
  { name: 'phone', theme: 'dark', size: [412, 850], state: game(table()), then: (p) => p.locator('.pile').first().click() },
];

(async () => {
  const browser = await chromium.launch();
  for (const { name, theme, size: [width, height], state, table: seats, then } of shots) {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, locale: 'en-GB', serviceWorkers: 'block' });
    await context.route(/scryfall/, (r) => r.abort());
    const page = await context.newPage();
    await page.addInitScript(([key, g, p]) => { localStorage[key] = g; localStorage['tb.prefs'] = p; }, [seats ? 'tb.table' : 'tb.game', JSON.stringify(seats ?? state), JSON.stringify(prefs(theme))]);
    await page.goto(url);
    await page.locator('.tile').first().waitFor();
    if (then) await then(page);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `docs/screenshots/${name}.png` });
    await context.close();
  }
  await browser.close();
})();
