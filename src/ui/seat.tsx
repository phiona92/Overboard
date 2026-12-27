import { createContext, useContext, useMemo } from 'react';
import type { ReactNode } from 'react';
import type { Mutation } from '../domain/board.ts';
import { COLORS } from '../domain/table.ts';
import type { Seat, Table } from '../domain/table.ts';
import type { Game } from '../domain/types.ts';
import { t } from '../i18n.ts';
import * as S from '../store.ts';
import type { Dialog, SeatUi } from '../store.ts';

const Context = createContext(0);
export const SeatProvider = ({ i, children }: { i: number; children: ReactNode }) => <Context value={i}>{children}</Context>;

/** Everything a component does, bound to the seat it is drawn in. */
export function bind(i: number) {
  return {
    i,
    act: (label: string, fn: (g: Game) => Game) => S.act(i, label, fn),
    actOn: (label: string, fn: (g: Game) => Mutation, extra?: Partial<S.Entry>) => S.actOn(i, label, fn, extra),
    actSeat: (label: string, fn: (s: Seat) => Seat, streak?: string) => S.actSeat(i, label, fn, streak ? { streak } : {}),
    undo: (steps?: number) => S.undo(i, steps),
    redo: () => S.redo(i),
    open: (d: Dialog) => S.open(i, d),
    close: () => S.close(i),
    toast: (text: string, undo?: boolean) => S.toast(i, text, undo),
    setUi: (p: Partial<SeatUi>) => S.setUi(i, p),
    setScope: (id: string, s: S.Scope) => S.setScope(i, id, s),
    game: () => S.seatOf(i).game,
    seat: () => S.seatOf(i),
    ui: () => S.useUi.getState().seats[i],
  };
}
export type Bound = ReturnType<typeof bind>;

export function useSeat(): Bound {
  const i = useContext(Context);
  return useMemo(() => bind(i), [i]);
}
export const useSeatData = (): Seat => { const i = useContext(Context); return S.useTable((s) => s.table.seats[i]); };
export const useGame = (): Game => useSeatData().game;
export const useSeatUi = (): SeatUi => { const i = useContext(Context); return S.useUi((u) => u.seats[i]); };
/** Several players share the screen, so the system keyboard, which always sits at the bottom, is of no use. */
export const useShared = () => S.useTable((s) => s.table.seats.length > 1);

export const seatName = (table: Table, i: number) => table.seats[i]?.name || t('player', { n: i + 1 });

export interface Rival { id: number; name: string; color: string }
/** Who can be attacked: the other seats, or for a lone player the opponents named in the settings. */
export function rivalsOf(table: Table, i: number, opponents: string[]): Rival[] {
  if (table.seats.length > 1) return table.seats.flatMap((s, j) => (j === i || s.out ? [] : [{ id: j, name: seatName(table, j), color: COLORS[s.color] }]));
  const free = COLORS.filter((_, k) => k !== table.seats[0].color);
  return [0, 1, 2].map((k) => ({ id: k, name: opponents[k] || t('opponent', { n: k + 1 }), color: free[[1, 4, 2][k]] }));
}
export function useRivals(): Rival[] {
  const i = useContext(Context);
  const table = S.useTable((s) => s.table);
  const opponents = S.usePrefs((s) => s.opponents);
  return rivalsOf(table, i, opponents);
}
export const colorOf = (s: Pick<Seat, 'color'>) => COLORS[s.color] ?? COLORS[0];
