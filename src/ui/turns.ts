import * as B from '../domain/board.ts';
import { openHits, unconfirmed } from '../domain/table.ts';
import { t } from '../i18n.ts';
import { endTurn, toast, useTable, useUi } from '../store.ts';
import type { Bound } from './seat.tsx';

/** The damage has to be dealt with first: taken, or thrown away on purpose. */
export function requestEndTurn() {
  const { table } = useTable.getState();
  if (openHits(table).length || unconfirmed(table) >= 0) {
    useUi.setState((u) => ({ ask: true, seats: u.seats.map((s, i) => (i === table.active ? { ...s, dialog: null, field: null, selected: null } : s)) }));
  } else finishTurn('drop');
}

export function finishTurn(open: 'take' | 'drop') {
  useUi.setState((u) => ({ ask: false, seats: u.seats.map((s) => ({ ...s, last: null })) }));
  const before = useTable.getState().table;
  const tapped = before.seats.map((s) => s.game.stacks.some((x) => x.tapped));
  const died = B.endTurn(before.seats[before.active].game).died;
  endTurn(t('hTurn', { n: before.turn }), open);
  const { active, seats } = useTable.getState().table;
  if (died) toast(before.active, t('wiped', { n: died }));
  if (seats.length > 1 && tapped[active]) toast(active, t('yourTurn'));
}

export const untapAll = (seat: Bound) => seat.act(t('untapStep'), B.untapStep);
