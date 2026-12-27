import * as B from '../domain/board.ts';
import { faceOf, isCreature } from '../domain/tokens.ts';
import type { Stack } from '../domain/types.ts';
import { PLUS } from '../domain/types.ts';
import { findToken } from '../data/library.ts';
import { counterLabel, t } from '../i18n.ts';
import { faceName } from '../names.ts';
import type { Scope } from '../store.ts';
import type { Bound } from './seat.tsx';

export const nameOf = (seat: Bound, s: Stack) => faceName(faceOf(seat.game(), s));
export const getStack = (seat: Bound, id: string) => seat.game().stacks.find((s) => s.id === id);
export const scopeOf = (s: Stack, scope: Record<string, Scope>): Scope => {
  const x = scope[s.id] ?? 'all';
  return x === 'all' || x >= s.count ? 'all' : x;
};
const size = (s: Stack, n: Scope) => (n === 'all' ? s.count : Math.min(n, s.count));

/** In the docked bar the selection follows the tokens that were just changed. */
const follow = (seat: Bound, from: string, to: string) => {
  if (seat.ui().selected === from && to && !getStack(seat, from)) seat.setUi({ selected: to });
};

export function tap(seat: Bound, s: Stack, n: Scope) {
  const vars = { name: nameOf(seat, s), n: size(s, n) };
  follow(seat, s.id, seat.actOn(t(s.tapped ? 'hUntap' : 'hTap', vars), (g) => B.setTapped(g, s.id, n, !s.tapped)));
}
/** On a planeswalker the ±1 keys are loyalty abilities; those costs are not modified by counter effects here. */
const isWalker = (seat: Bound, s: Stack) => /planeswalker/i.test(faceOf(seat.game(), s).type) && !isCreature(seat.game(), s);
const loyalty = (seat: Bound, s: Stack, n: Scope, by: number) =>
  follow(seat, s.id, seat.actOn(t('hCounter', { name: nameOf(seat, s), c: `${by > 0 ? '+' : '−'}1 ${counterLabel('loyalty')}` }), (g) => B.addCounters(g, s.id, n, 'loyalty', by, false)));

export function plusOne(seat: Bound, s: Stack, n: Scope) {
  if (isWalker(seat, s)) return loyalty(seat, s, n, 1);
  follow(seat, s.id, seat.actOn(t('hCounter', { name: nameOf(seat, s), c: `+1 ${counterLabel(PLUS)}` }), (g) => B.addCounters(g, s.id, n, PLUS, 1)));
}
export function minusOne(seat: Bound, s: Stack, n: Scope) {
  if (isWalker(seat, s)) return loyalty(seat, s, n, -1);
  follow(seat, s.id, seat.actOn(t('hCounter', { name: nameOf(seat, s), c: '−1' }), (g) => B.minusOne(g, s.id, n)));
}
export function leave(seat: Bound, s: Stack, n: Scope, cause: B.Cause) {
  const key = cause === 'die' ? 'hDie' : cause === 'sac' ? 'hSac' : 'hRemove';
  seat.act(t(key, { name: nameOf(seat, s), n: size(s, n) }), (g) => B.remove(g, s.id, n, cause));
}
/** One more of the same, as if it were created: doublers apply. */
export function addOne(seat: Bound, s: Stack) {
  seat.act(t('hCreate', { n: 1, name: nameOf(seat, s) }), (g) => {
    const r = { ...B.copyRequest(g, s, 1), tapped: false };
    return B.create(g, r, B.planCreate(g, r, findToken));
  });
}

/** All → 1 → custom number → All. */
export function cycleScope(seat: Bound, s: Stack, now: Scope) {
  if (now === 'all') seat.setScope(s.id, 1);
  else if (now === 1 && s.count > 2) seat.setUi({ dialog: { type: 'scope', id: s.id } });
  else seat.setScope(s.id, 'all');
}
