import * as B from '../domain/board.ts';
import { faceOf, isCreature } from '../domain/tokens.ts';
import type { Stack } from '../domain/types.ts';
import { PLUS } from '../domain/types.ts';
import { counterLabel, t } from '../i18n.ts';
import { act, actOn, setScope, useGame, useUi } from '../store.ts';
import type { Scope } from '../store.ts';

export const nameOf = (s: Stack) => faceOf(useGame.getState().game, s).name;
export const getStack = (id: string) => useGame.getState().game.stacks.find((s) => s.id === id);
export const scopeOf = (s: Stack, scope: Record<string, Scope>): Scope => {
  const x = scope[s.id] ?? 'all';
  return x === 'all' || x >= s.count ? 'all' : x;
};
const size = (s: Stack, n: Scope) => (n === 'all' ? s.count : Math.min(n, s.count));

/** In the docked bar the selection follows the tokens that were just changed. */
const follow = (from: string, to: string) => {
  if (useUi.getState().selected === from && to && !getStack(from)) useUi.setState({ selected: to });
};

export function tap(s: Stack, n: Scope) {
  const vars = { name: nameOf(s), n: size(s, n) };
  follow(s.id, actOn(t(s.tapped ? 'hUntap' : 'hTap', vars), (g) => B.setTapped(g, s.id, n, !s.tapped)));
}
/** On a planeswalker the ±1 keys are loyalty abilities; those costs are not modified by counter effects here. */
const isWalker = (s: Stack) => /planeswalker/i.test(faceOf(useGame.getState().game, s).type) && !isCreature(useGame.getState().game, s);
const loyalty = (s: Stack, n: Scope, by: number) =>
  follow(s.id, actOn(t('hCounter', { name: nameOf(s), c: `${by > 0 ? '+' : '−'}1 ${counterLabel('loyalty')}` }), (g) => B.addCounters(g, s.id, n, 'loyalty', by, false)));

export function plusOne(s: Stack, n: Scope) {
  if (isWalker(s)) return loyalty(s, n, 1);
  follow(s.id, actOn(t('hCounter', { name: nameOf(s), c: `+1 ${counterLabel(PLUS)}` }), (g) => B.addCounters(g, s.id, n, PLUS, 1)));
}
export function minusOne(s: Stack, n: Scope) {
  if (isWalker(s)) return loyalty(s, n, -1);
  follow(s.id, actOn(t('hCounter', { name: nameOf(s), c: '−1' }), (g) => B.minusOne(g, s.id, n)));
}
export function leave(s: Stack, n: Scope, cause: B.Cause) {
  const key = cause === 'die' ? 'hDie' : cause === 'sac' ? 'hSac' : 'hRemove';
  act(t(key, { name: nameOf(s), n: size(s, n) }), (g) => B.remove(g, s.id, n, cause));
}

/** All → 1 → custom number → All. */
export function cycleScope(s: Stack, now: Scope) {
  if (now === 'all') setScope(s.id, 1);
  else if (now === 1 && s.count > 2) useUi.setState({ dialog: { type: 'scope', id: s.id } });
  else setScope(s.id, 'all');
}
