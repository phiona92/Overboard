import { Undo2, X } from 'lucide-react';
import { hubGap, placeStyle } from '../domain/seats.ts';
import type { Place } from '../domain/seats.ts';
import * as T from '../domain/table.ts';
import { attackSummary } from '../domain/board.ts';
import { useLibrary } from '../data/library.ts';
import { t } from '../i18n.ts';
import { leaveGame, setTable, settleHit, useTable, useUi } from '../store.ts';
import { ActionsDialog } from './ActionsDialog.tsx';
import { AddDialog } from './AddDialog.tsx';
import { Board } from './Board.tsx';
import { Stepper } from './controls.tsx';
import { DetailDialog } from './DetailDialog.tsx';
import { Edge, FightBar, Plate } from './Edge.tsx';
import { EffectsDialog } from './EffectsDialog.tsx';
import { FeaturesDialog, LifeDialog, MenuDialog, ProfileDialog } from './PlayerDialogs.tsx';
import { CountDialog, HistoryDialog, ScopeDialog, SettingsDialog, ShareDialog } from './MiscDialogs.tsx';
import { SeatProvider, colorOf, seatName, useSeat, useSeatData, useSeatUi, useShared } from './seat.tsx';
import { finishTurn } from './turns.ts';

export function SeatView({ i, places, hub, update }: { i: number; places: Place[]; hub: { x: number; y: number } | null; update: (() => void) | null }) {
  const table = useTable((s) => s.table), dialog = useUi((u) => !!u.seats[i]?.dialog);
  const place = places[i], s = table.seats[i], shared = table.seats.length > 1;
  const gap = hub && hubGap(place, hub);
  const cls = ['seat', shared ? 'shared' : 'solo', shared && table.active === i && 'turn', s.out && 'out', gap?.side && `gap-${gap.side}`, gap && !gap.bottom && !gap.side && 'gap-top'].filter(Boolean).join(' ');
  // iPadOS puts its own button over the top left corner of a page in full screen.
  const corner = place.r === 270 ? null : place.x < 4 && place.y < 4 ? place.r : null;
  return (
    <SeatProvider i={i}>
      <section className={cls} data-corner={corner ?? undefined} data-seat={i} style={{ ...placeStyle(place), '--gap-w': `${gap?.w ?? 0}px`, '--gap-h': `${gap?.h ?? 0}px` } as React.CSSProperties} aria-label={t('seatOf', { name: seatName(table, i) })}>
        <div className="mat" inert={dialog}>
          {s.out ? <Gone /> : <Board gap={gap} />}
          <Bars />
          <FightBar />
          <Edge gap={gap} />
          <Aim places={places} />
        </div>
        <Dialogs places={places} />
        <Toasts update={i === 0 ? update : null} />
      </section>
    </SeatProvider>
  );
}

function Dialogs({ places }: { places: Place[] }) {
  const { dialog: d } = useSeatUi();
  switch (d?.type) {
    case 'add': return <AddDialog key={d.handoff && JSON.stringify(d.handoff)} tab={d.tab} handoff={d.handoff} />;
    case 'detail': return <DetailDialog key={d.id} id={d.id} n={d.n} />;
    case 'count': return <CountDialog id={d.id} />;
    case 'scope': return <ScopeDialog id={d.id} />;
    case 'effects': return <EffectsDialog />;
    case 'actions': return <ActionsDialog />;
    case 'settings': return <SettingsDialog />;
    case 'history': return <HistoryDialog />;
    case 'share': return <ShareDialog />;
    case 'menu': return <MenuDialog />;
    case 'life': return <LifeDialog places={places} />;
    case 'profile': return <ProfileDialog />;
    case 'features': return <FeaturesDialog />;
    default: return null;
  }
}

function Toasts({ update }: { update: (() => void) | null }) {
  const seat = useSeat(), { toast: note, dialog } = useSeatUi();
  const loading = useLibrary((s) => s.loading);
  return (
    <div className={dialog ? 'toasts high' : 'toasts'} role="status">
      {note && <p key={note.id}>{note.text}{note.undo && !dialog && <button onClick={() => { seat.undo(); seat.setUi({ toast: null }); }}>{t('undo')}</button>}</p>}
      {seat.i === 0 && loading && loading.total > 0 && <p>{t('refreshing', { n: loading.done, m: loading.total })}</p>}
      {update && !dialog && <p>{t('update')}<button onClick={update}>{t('reload')}</button></p>}
    </div>
  );
}

function Gone() {
  const seat = useSeat(), table = useTable((s) => s.table);
  return (
    <div className="gone">
      <strong>{t('isOut', { name: seatName(table, seat.i) })}</strong>
      <button className="plain" onClick={() => seat.undo()}><Undo2 />{t('backIn')}</button>
    </div>
  );
}

/** Questions that somebody has to answer: they sit right above the player's own edge. */
function Bars() {
  const seat = useSeat(), me = useSeatData(), table = useTable((s) => s.table), ask = useUi((u) => u.ask);
  const why = T.lost(table, me), open = T.openHits(table), loose = T.unconfirmed(table);
  if (ask && seat.i === table.active && (open.length || loose >= 0)) {
    const back = () => useUi.setState({ ask: false });
    return (
      <div className="bar" role="alertdialog" aria-label={t('askEnd')}>
        <p>{t('askEnd')}<small>{open.length ? `${t('askOpen')} ${open.map(({ i, h }) => `${seatName(table, i)} ${T.hitTotal(h)}`).join(', ')}` : t('askLoose')}</small></p>
        <button className="key" onClick={back}>{t('back')}</button>
        {open.length > 0 && <button className="key" onClick={() => finishTurn('take')}>{t('takeAll')}</button>}
        <button className="key red" onClick={() => finishTurn('drop')}>{t(open.length ? 'dropAll' : 'endTurn')}</button>
      </div>
    );
  }
  if (me.hits.length) {
    return <>{me.hits.map((h) => {
      const n = T.hitTotal(h), by = table.seats[h.by];
      const info = [t('bodiesN', { n: h.bodies }), h.flying && t('flyingN', { n: h.flying }), h.trample && t('trampleN', { n: h.trample }), h.infect && t('infectN', { n: h.infect })].filter(Boolean).join(', ');
      return (
        <div key={h.id} className="bar" role="group" aria-label={t('attacksYou', { name: seatName(table, h.by) })}>
          <Plate name={seatName(table, h.by)} color={colorOf(by)}>{h.damage + h.infect}</Plate>
          <p>{t('attacksYou', { name: seatName(table, h.by) })}<small>{info}</small></p>
          <Stepper label={t('damage')} min={0} value={n} onChange={(v) => setTable((x) => T.setAdjust(x, seat.i, h.id, v - h.damage - h.infect))} />
          <button className="key red" onClick={() => settleHit(seat.i, h.id, true, t('hTaken', { n, name: seatName(table, h.by) }))}>{t(table.on.life ? 'takeDamage' : 'settled', { n })}</button>
          <button className="icon slim" onClick={() => { settleHit(seat.i, h.id, false, t('hWaved', { name: seatName(table, h.by) })); seat.toast(t('waved'), true); }} aria-label={t('waveOff')}><X /></button>
        </div>
      );
    })}</>;
  }
  if (why) {
    const alone = table.seats.length === 1;
    return (
      <div className="bar" role="alertdialog" aria-label={t(`lost_${why}`)}>
        <p>{t(`lost_${why}`)}{!alone && <small>{t('leavesWithYou')}</small>}</p>
        <button className="key" onClick={() => seat.actSeat(t('playOn'), (s) => ({ ...s, stays: true }))}>{t('playOn')}</button>
        {!alone && <button className="key red" onClick={() => leaveGame(seat.i, t('leaveGame'))}>{t('leaveGame')}</button>}
      </div>
    );
  }
  return null;
}

/** While somebody chooses attackers, the other seats are targets that can be touched themselves. */
function Aim({ places }: { places: Place[] }) {
  const seat = useSeat(), me = useSeatData(), table = useTable((s) => s.table), shared = useShared();
  const by = table.seats.map((s, j) => (j !== seat.i && s.game.combat?.phase === 'declare' ? j : -1)).filter((j) => j >= 0).sort((a, b) => Number(b === table.active) - Number(a === table.active))[0];
  if (!shared || by === undefined || me.out) return null;
  const combat = table.seats[by].game.combat!, on = combat.target === seat.i, sum = attackSummary(table.seats[by].game)[seat.i];
  const aim = () => setTable((x) => T.mapSeat(x, by, (s) => (s.game.combat ? { ...s, game: { ...s.game, combat: { ...s.game.combat, target: seat.i } } } : s)));
  return <>
    <i className={on ? 'aim on' : 'aim'} aria-hidden />
    <button className={`aim-at${on ? ' on' : ''}${(places[by].r - places[seat.i].r) % 180 ? ' across' : ''}`} style={{ rotate: `${places[by].r - places[seat.i].r}deg` }} onClick={aim}>{on ? t('aimed', { n: (sum?.power ?? 0) + (sum?.infect ?? 0) }) : t('aimHere')}</button>
  </>;
}
