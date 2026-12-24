import { create } from 'zustand';
import { emptyGame } from './domain/board.ts';
import type { Mutation } from './domain/board.ts';
import type { Handoff } from './domain/handoff.ts';
import type { Effect, Game, TokenDef } from './domain/types.ts';

const read = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(`tb.${key}`);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
};
const write = (key: string, v: unknown) => {
  try { localStorage.setItem(`tb.${key}`, JSON.stringify(v)); } catch { /* storage blocked or full */ }
};

/* ---------- game with history ---------- */

export interface Entry { game: Game; label: string; at: number }
interface GameStore { game: Game; past: Entry[]; future: Entry[] }
const LIMIT = 80;

export const useGame = create<GameStore>(() => read('game', { game: emptyGame(), past: [], future: [] }));

let timer: ReturnType<typeof setTimeout> | undefined;
const saveGame = () => {
  const { game, past } = useGame.getState();
  write('game', { game, past: past.slice(-15), future: [] });
};
useGame.subscribe(() => {
  clearTimeout(timer);
  timer = setTimeout(saveGame, 250);
});
if (typeof window !== 'undefined') window.addEventListener('pagehide', saveGame);

/** The single way to change the board; every call is one undo step. */
export function act(label: string, fn: (g: Game) => Game) {
  const { game, past } = useGame.getState();
  const next = fn(game);
  if (next === game) return;
  useGame.setState({ game: next, past: [...past, { game, label, at: Date.now() }].slice(-LIMIT), future: [] });
}

export function actOn(label: string, fn: (g: Game) => Mutation): string {
  let id = '';
  act(label, (g) => {
    const m = fn(g);
    id = m.id;
    return m.game;
  });
  return id;
}

/** Goes back several steps at once when picked from the history list. */
export function undo(steps = 1) {
  const { game, past, future } = useGame.getState();
  if (!past.length) return;
  const cut = Math.max(0, past.length - steps);
  const undone = past.slice(cut);
  const redo = undone.map((e, i) => ({ ...e, game: undone[i + 1]?.game ?? game }));
  useGame.setState({ game: undone[0].game, past: past.slice(0, cut), future: [...redo, ...future] });
}

export function redo() {
  const { game, past, future } = useGame.getState();
  const [next, ...rest] = future;
  if (next) useGame.setState({ game: next.game, past: [...past, { ...next, game }], future: rest });
}

/* ---------- things that outlive a game ---------- */

export type Theme = 'system' | 'light' | 'dark' | 'oled';
export type Lang = 'system' | 'de' | 'en';

export interface Deck { id: string; name: string; tokens: { def: TokenDef; from: string[] }[]; cards: string[] }

interface Prefs {
  theme: Theme;
  lang: Lang;
  awake: boolean;
  opponents: string[];
  favourites: TokenDef[];
  recent: TokenDef[];
  decks: Deck[];
  activeDeck: string | null;
}

export const usePrefs = create<Prefs>(() =>
  read('prefs', { theme: 'system', lang: 'system', awake: true, opponents: ['', '', ''], favourites: [], recent: [], decks: [], activeDeck: null }));
usePrefs.subscribe((s) => write('prefs', s));
// A deck may arrive in another tab. Without this, the next change here would overwrite it.
if (typeof window !== 'undefined') window.addEventListener('storage', (e) => { if (e.key === 'tb.prefs' && e.newValue) usePrefs.setState(JSON.parse(e.newValue)); });

export const toggleFavourite = (d: TokenDef) =>
  usePrefs.setState((s) => ({
    favourites: s.favourites.some((x) => x.key === d.key) ? s.favourites.filter((x) => x.key !== d.key) : [...s.favourites, d],
  }));
export const remember = (d: TokenDef) =>
  usePrefs.setState((s) => ({ recent: [d, ...s.recent.filter((x) => x.key !== d.key)].slice(0, 24) }));

export function newGame(keepEffects: boolean, label: string) {
  act(label, (g) => ({ ...emptyGame(), effects: keepEffects ? g.effects.map((e): Effect => ({ ...e, on: false })) : [] }));
}

export const exportAll = () => JSON.stringify({ app: 'overboard', v: 1, game: useGame.getState().game, prefs: usePrefs.getState() });
export function importAll(text: string) {
  const d = JSON.parse(text);
  if (!['overboard', 'token-board'].includes(d?.app) || !Array.isArray(d.game?.stacks)) throw new Error('format');
  usePrefs.setState(d.prefs);
  useGame.setState({ game: { ...emptyGame(), ...d.game }, past: [], future: [] });
}

/* ---------- interface state ---------- */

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
  | null;

export type Scope = number | 'all';

interface Ui { dialog: Dialog; selected: string | null; scope: Record<string, Scope>; toast: { text: string; id: number } | null }
export const useUi = create<Ui>(() => ({ dialog: null, selected: null, scope: {}, toast: null }));

export const open = (dialog: Dialog) => useUi.setState({ dialog });
export const close = () => useUi.setState({ dialog: null });
export const setScope = (id: string, s: Scope) => useUi.setState((u) => ({ scope: { ...u.scope, [id]: s } }));
let toastTimer: ReturnType<typeof setTimeout>;
export function toast(text: string) {
  clearTimeout(toastTimer);
  useUi.setState({ toast: { text, id: Date.now() } });
  toastTimer = setTimeout(() => useUi.setState({ toast: null }), Math.max(3500, text.length * 50));
}
