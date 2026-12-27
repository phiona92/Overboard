import { ArrowLeft, Crown, Ellipsis, FastForward, Flag, Group, Menu, Minus, Plus, Redo2, RotateCcw, Skull, Sparkles, Swords, Undo2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import * as B from '../domain/board.ts';
import type { HubGap } from '../domain/seats.ts';
import { COUNTERS, addLife, worstCommander } from '../domain/table.ts';
import { attackPotential, countOf, doomed, faceOf, isResource } from '../domain/tokens.ts';
import type { Game, Stack } from '../domain/types.ts';
import { embedded, goBack } from '../embed.ts';
import { t } from '../i18n.ts';
import { faceName, nameWithCount } from '../names.ts';
import { cancelAttack, setTable, useTable, useUi } from '../store.ts';
import { mapSeat } from '../domain/table.ts';
import { addOne, leave, scopeOf } from './actions.ts';
import { Buttons } from './Board.tsx';
import { FEATURE_ICON } from './features.ts';
import { Glyph } from './Glyph.tsx';
import { Hold } from './hold.tsx';
import { colorOf, seatName, useGame, useRivals, useSeat, useSeatData, useSeatUi, useShared } from './seat.tsx';
import type { Rival } from './seat.tsx';
import { requestEndTurn, untapAll } from './turns.ts';

/** Name and number on the player's colour. */
export const Plate = ({ name, color, children, low }: { name: string; color: string; children?: ReactNode; low?: boolean }) => (
  <span className={low ? 'plate low' : 'plate'} style={{ background: color }}><small>{name}</small>{children !== undefined && <b>{children}</b>}</span>
);

export const effectsLabel = (g: Game): string => {
  const f = g.effects.filter((e) => e.on && e.kind === 'token' && e.op === 'x' && !Object.keys(e.filter).length).reduce((n, e) => n * (e.n ?? 2) ** e.copies, 1);
  if (f > 1) return t('fxTokens', { n: f });
  const on = g.effects.filter((e) => e.on).length;
  return on ? `${t('effects')}: ${on}` : t('effects');
};

function Life() {
  const seat = useSeat(), s = useSeatData(), table = useTable((x) => x.table);
  const [sum, setSum] = useState(0);
  const before = useRef(s.life);
  // What has just changed, for a moment: "was that five or six?"
  useEffect(() => {
    const by = s.life - before.current;
    before.current = s.life;
    if (by) setSum((x) => x + by);
  }, [s.life]);
  useEffect(() => {
    if (!sum) return;
    const id = setTimeout(() => setSum(0), 2000);
    return () => clearTimeout(id);
  }, [sum]);
  const by = (n: number) => seat.actSeat(t('life'), (x) => addLife(x, n), 'life');
  return (
    <div className="life">
      <Hold onStep={() => by(-1)} aria-label={t('lifeLess')}><Minus /></Hold>
      <button className="life-main" onClick={() => seat.open({ type: 'life' })} aria-label={`${t('life')}: ${s.life}`}><Plate name={seatName(table, seat.i)} color={colorOf(s)} low={s.life <= 10}>{s.life}</Plate></button>
      <Hold onStep={() => by(1)} aria-label={t('lifeMore')}><Plus /></Hold>
      {sum !== 0 && <output className="delta">{sum > 0 ? `+${sum}` : `−${-sum}`}</output>}
    </div>
  );
}

/** Counters that are not zero, small; a touch opens them all. */
function Minis() {
  const seat = useSeat(), s = useSeatData(), table = useTable((x) => x.table);
  const { on } = table, list: { key: string; icon: ReactNode; n: number | ''; bad: boolean; label: string }[] = [];
  const worst = worstCommander(s);
  if (on.cmd && worst) list.push({ key: 'cmd', icon: <FEATURE_ICON.cmd />, n: worst, bad: worst >= 15, label: t('worstCmd') });
  for (const f of COUNTERS) {
    const n = s.counters[f] ?? 0, Icon = FEATURE_ICON[f];
    if (on[f] && n && f !== 'tax') list.push({ key: f, icon: <Icon />, n, bad: f === 'poison' && n >= 7, label: t(`f_${f}`) });
  }
  if (on.mono && table.monarch === seat.i) list.push({ key: 'monarch', icon: <Crown />, n: '', bad: false, label: t('monarch') });
  if (on.mono && table.initiative === seat.i) list.push({ key: 'initiative', icon: <Flag />, n: '', bad: false, label: t('initiative') });
  // Without a life total there is no plate to touch, so the way to the counters needs its own button.
  if (!list.length) return !on.life && Object.values(on).some(Boolean) ? <button className="icon slim" onClick={() => seat.open({ type: 'life' })} aria-label={t('myCounters')}><FEATURE_ICON.poison /></button> : null;
  return (
    <button className="minis" onClick={() => seat.open({ type: 'life' })} aria-label={list.map((x) => `${x.label} ${x.n}`).join(', ')}>
      {list.map((x) => <span key={x.key} className={x.bad ? 'bad' : ''} title={x.label}>{x.icon}{x.n}</span>)}
    </button>
  );
}

function Resources({ list }: { list: Stack[] }) {
  const seat = useSeat(), g = useGame(), { selected } = useSeatUi();
  return (
    <div className="resources">
      {list.map((s) => {
        const f = faceOf(g, s);
        return (
          <button key={s.id} className={s.tapped ? 'resource is-tapped' : s.phased ? 'resource is-phased' : 'resource'} aria-pressed={selected === s.id} onClick={() => seat.setUi({ selected: selected === s.id ? null : s.id })}
            aria-label={`${nameWithCount(f, s.count)}${s.tapped ? `, ${t('tapped')}` : ''}${s.phased ? `, ${t('phasedOut')}` : ''}`} title={faceName(f)}>
            <Glyph name={f.name} />{s.count}
          </button>
        );
      })}
    </div>
  );
}

export function Tally({ g }: { g: Game }) {
  const rows: [string, number][] = [[t('creatures'), countOf(g, 'creature')], [t('created'), g.turn.created], [t('died'), g.turn.died], ...(g.turn.sacrificed ? [[t('sacrificed'), g.turn.sacrificed] as [string, number]] : [])];
  const turn = useTable((s) => s.table.turn);
  return (
    <dl className="tally" aria-label={t('thisTurn')}>
      <div className="turn-no"><dt>{t('turn', { n: '' }).trim()}</dt><dd>{turn}</dd></div>
      {rows.map(([k, n]) => <div key={k}><dt>{k}</dt><dd>{n}</dd></div>)}
    </dl>
  );
}

const Extra = ({ r }: { r?: ReturnType<typeof B.attackSummary>[number] }) => {
  const parts = r ? [r.flying && t('flyingN', { n: r.flying }), r.trample && t('trampleN', { n: r.trample }), r.infect && t('infectN', { n: r.infect })].filter(Boolean) : [];
  return parts.length ? <small>{parts.join(', ')}</small> : null;
};
const total = (r?: ReturnType<typeof B.attackSummary>[number]) => (r?.power ?? 0) + (r?.infect ?? 0);

function Declare({ g, rivals, style }: { g: Game; rivals: Rival[]; style: CSSProperties }) {
  const seat = useSeat();
  const sum = B.attackSummary(g);
  const bodies = Object.values(sum).reduce((n, r) => n + r.bodies, 0);
  const aim = (target: number) => setTable((x) => mapSeat(x, seat.i, (s) => (s.game.combat ? { ...s, game: { ...s.game, combat: { ...s.game.combat, target } } } : s)));
  return (
    <div className="edge fighting" style={style} role="toolbar" aria-label={t('attack')}>
      <button className="icon slim" onClick={() => { seat.setUi({ last: null }); cancelAttack(seat.i, t('cancelAttack')); }} aria-label={t('cancelAttack')}><X /></button>
      <div className="targets" role="radiogroup" aria-label={t('opponents')}>
        {rivals.map((r) => (
          <button key={r.id} role="radio" aria-checked={g.combat!.target === r.id} onClick={() => aim(r.id)}><Plate name={r.name} color={r.color}>{total(sum[r.id])}</Plate><Extra r={sum[r.id]} /></button>
        ))}
      </div>
      <i className="break" />
      <button className="key grow" onClick={() => { seat.setUi({ last: null }); seat.act(t('attackAll'), B.attackWithAll); }}>{t('attackAll')}</button>
      <button className="key red grow" disabled={!bodies} onClick={() => { seat.setUi({ last: null }); seat.act(t('hAttack'), B.confirmAttack); }}>{bodies ? <><Swords />{t('attackGo', { n: bodies })}</> : t(attackPotential(g) ? 'chooseAttackers' : 'noAttackers')}</button>
    </div>
  );
}

/** After blocks: mark who dies, boost, and only then let go. */
export function FightBar() {
  const seat = useSeat(), g = useGame(), rivals = useRivals();
  // The question about the end of the turn takes its place.
  const ask = useUi((u) => u.ask), mine = useTable((s) => s.table.active === seat.i);
  if (g.combat?.phase !== 'fight' || (ask && mine)) return null;
  const sum = B.attackSummary(g);
  const end = () => {
    const before = g.turn.died;
    seat.act(t('hCombat'), B.endCombat);
    const died = seat.game().turn.died - before;
    if (died) seat.toast(t('wiped', { n: died }), true);
  };
  return (
    <section className="fight" aria-label={t('attack')}>
      <p>{t('losses')}</p>
      <div className="sums">{rivals.filter((r) => sum[r.id]).map((r) => <span key={r.id}><Plate name={r.name} color={r.color}>{total(sum[r.id])}</Plate><Extra r={sum[r.id]} /></span>)}</div>
      <button className="key red" onClick={end}>{t('endCombat')}</button>
    </section>
  );
}

function Dock({ s, style }: { s: Stack; style: CSSProperties }) {
  const seat = useSeat(), g = useGame(), { scope } = useSeatUi();
  const f = faceOf(g, s), resource = isResource(g, s);
  return (
    <div className="edge dock" style={style} role="toolbar" aria-label={faceName(f)}>
      <strong>{faceName(f)}<small>×{s.count}{s.tapped ? ` ${t('tapped')}` : ''}{s.phased ? ` ${t('phasedOut')}` : ''}</small></strong>
      <div className="dock-keys">
        {!resource ? <Buttons s={s} scope={scopeOf(s, scope)} all /> : <>
          {g.defs[s.def].kind !== 'emblem' && <>
            <Hold onStep={() => { const now = seat.game().stacks.find((x) => x.id === s.id); if (now) leave(seat, now, 1, 'sac'); }}><b>−1</b><span>{t('sacrifice')}</span></Hold>
            <button onClick={() => addOne(seat, s)}><b>+1</b><span>{t('createShort')}</span></button>
            <button disabled={s.count < 5} onClick={() => leave(seat, s, 5, 'sac')}><b>−5</b><span>{t('sacrifice')}</span></button>
          </>}
          <button onClick={() => seat.open({ type: 'detail', id: s.id, n: s.count })}><Ellipsis /><span>{t('more')}</span></button>
        </>}
      </div>
      <button className="icon slim" onClick={() => seat.setUi({ selected: null })} aria-label={t('close')}><X /></button>
    </div>
  );
}

/** The player's own edge of the table: takes the place of a toolbar and a footer. */
export function Edge({ gap }: { gap: HubGap | null }) {
  const seat = useSeat(), g = useGame(), me = useSeatData(), shared = useShared(), rivals = useRivals(), { selected } = useSeatUi();
  const table = useTable((s) => s.table);
  const past = useTable((s) => s.past[seat.i]?.at(-1)), next = useTable((s) => s.future[seat.i]?.[0]);
  const style: CSSProperties = gap?.bottom && gap.side ? { [gap.side === 'left' ? 'paddingLeft' : 'paddingRight']: gap.w + 4 } : {};
  if (me.out) return null;
  if (g.combat?.phase === 'declare') return <Declare g={g} rivals={rivals} style={style} />;
  const chosen = g.stacks.find((s) => s.id === selected);
  if (chosen) return <Dock s={chosen} style={style} />;
  const resources = g.stacks.filter((s) => isResource(g, s));
  const doom = g.stacks.filter((s) => doomed(g, s)).reduce((n, s) => n + s.count, 0);
  const attack = () => {
    if (g.combat) return cancelAttack(seat.i, t('cancelAttack'));
    seat.setUi({ selected: null, last: null, scope: {} });
    seat.act(t('attack'), (x) => B.startCombat(x, rivals[0]?.id ?? 0));
  };
  const lit = g.effects.some((e) => e.on);
  return (
    <div className="edge" style={style}>
      <div className="edge-info">
        {!shared && embedded() && <button className="icon back" onClick={goBack} aria-label={t('backTo')} title={t('backTo')}><ArrowLeft /></button>}
        {table.on.life ? <Life /> : (shared || me.name) && <button className="life-main" onClick={() => seat.open({ type: 'profile' })}><Plate name={seatName(table, seat.i)} color={colorOf(me)} /></button>}
        <Minis />
        <Resources list={resources} />
        {!shared && <Tally g={g} />}
      </div>
      <div className="edge-keys">
        {doom > 0 && <button className="key red" onClick={() => seat.act(t('bury'), B.buryDoomed)} aria-label={t('buryAll', { n: doom })}><Skull /><span className="long">{t('buryAll', { n: doom })}</span><b className="short">{doom}</b></button>}
        {!shared && <>
          <button className="key grow" onClick={() => untapAll(seat)}><RotateCcw /><span>{t('untapStep')}</span></button>
          <button className="key grow" onClick={requestEndTurn}><FastForward /><span>{t('endTurn')}</span></button>
        </>}
        <button className="key grow" aria-pressed={!!g.combat} onClick={attack} aria-label={`${t('attack')}: ${attackPotential(g)}`}><Swords /><span className="long">{t('attack')}</span><b>{attackPotential(g)}</b></button>
        {!shared && <>
          <button className={lit ? 'key extra lit' : 'key extra'} onClick={() => seat.open({ type: 'effects' })}><Sparkles /><span>{effectsLabel(g)}</span></button>
          <button className="key extra" onClick={() => seat.open({ type: 'actions' })} aria-label={t('board')}><Group /><span>{t('boardShort')}</span></button>
        </>}
        <button className="icon slim" disabled={!past} onClick={() => seat.undo()} aria-label={t('undo')} title={past?.label}><Undo2 /></button>
        {!shared && <button className="icon slim extra" disabled={!next} onClick={() => seat.redo()} aria-label={t('redo')} title={next?.label}><Redo2 /></button>}
        <button className="icon slim" onClick={() => seat.open({ type: 'menu' })} aria-label={t('menu')}><Menu /></button>
        <button className="key main grow" onClick={() => seat.open({ type: 'add' })} aria-label={t('addToken')}><Plus /><span className="long">{t('tabToken')}</span></button>
      </div>
    </div>
  );
}
