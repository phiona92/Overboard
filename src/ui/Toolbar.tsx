import { ArrowLeft, Expand, FastForward, Group, History, Library, Menu, Plus, QrCode, Redo2, RotateCcw, Settings, Skull, Sparkles, SquarePlus, Swords, Undo2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import * as B from '../domain/board.ts';
import { attackPotential, doomed } from '../domain/tokens.ts';
import type { Game } from '../domain/types.ts';
import { MANAHOARD, cutOff, embedded, goBack } from '../embed.ts';
import { t } from '../i18n.ts';
import { act, newGame, open, redo, toast, undo, useGame, useUi } from '../store.ts';
import type { Scope } from '../store.ts';
import { opponentName } from './Board.tsx';
import { Modal, Seg, Toggle } from './controls.tsx';

function endTurn() {
  let died = 0;
  act(t('endTurn'), (g) => {
    const r = B.endTurn(g);
    died = r.died;
    return r.game;
  });
  if (died) toast(t('wiped', { n: died }));
}

function fxLabel(g: Game): string {
  const f = g.effects.filter((e) => e.on && e.kind === 'token' && e.op === 'x' && !Object.keys(e.filter).length).reduce((n, e) => n * (e.n ?? 2) ** e.copies, 1);
  if (f > 1) return t('fxTokens', { n: f });
  const on = g.effects.filter((e) => e.on).length;
  return on ? `${t('effects')}: ${on}` : t('effects');
}

export function Toolbar() {
  const { game: g, past, future } = useGame();
  const [menu, setMenu] = useState(false);
  const [fresh, setFresh] = useState(false);
  const doom = g.stacks.filter((s) => doomed(g, s)).reduce((n, s) => n + s.count, 0);
  const pick = (fn: () => void) => () => { setMenu(false); fn(); };
  return (
    <header className="bar">
      {embedded() && <button className="icon back" onClick={goBack} aria-label={t('backTo')} title={t('backTo')}><ArrowLeft /></button>}
      <button className="primary" aria-label={t('addToken')} onClick={() => open({ type: 'add' })}><Plus /><span>{t('addToken')}</span></button>
      <button onClick={() => act(t('untapStep'), B.untapStep)}><RotateCcw /><span>{t('untapStep')}</span></button>
      <button onClick={endTurn}><FastForward /><span>{t('endTurn')}</span></button>
      <button aria-pressed={!!g.combat} onClick={() => (g.combat ? act(t('cancel'), B.cancelCombat) : act(t('attack'), B.startCombat))}>
        <Swords /><span className="keep">{t('attack')} <b>{attackPotential(g)}</b></span>
      </button>
      <button className={g.effects.some((e) => e.on) ? 'lit' : ''} onClick={() => open({ type: 'effects' })}><Sparkles /><span>{fxLabel(g)}</span></button>
      <button aria-label={t('board')} onClick={() => open({ type: 'actions' })}><Group /><span className="long">{t('board')}</span><span className="short">{t('boardShort')}</span></button>
      {doom > 0 && <button className="danger" onClick={() => act(t('bury'), B.buryDoomed)}><Skull /><span className="keep">{t('buryAll', { n: doom })}</span></button>}
      <i className="gap" />
      <button className="icon" disabled={!past.length} onClick={() => undo()} aria-label={t('undo')} title={past.at(-1)?.label}><Undo2 /></button>
      <button className="icon" disabled={!future.length} onClick={redo} aria-label={t('redo')}><Redo2 /></button>
      <button className="icon" aria-expanded={menu} onClick={() => setMenu(!menu)} aria-label={t('menu')}><Menu /></button>
      {menu && <>
        <button className="veil" onClick={() => setMenu(false)} aria-label={t('close')} />
        <div className="menu">
          {embedded() ? <button onClick={pick(goBack)}><ArrowLeft />{t('backTo')}</button> : cutOff() ? <button onClick={pick(() => toast(t('toHoardApp')))}><Library />{t('toHoard')}</button>
            : <a href={MANAHOARD}><Library />{t('toHoard')}</a>}
          <button onClick={pick(() => open({ type: 'history' }))}><History />{t('history')}</button>
          <button onClick={pick(() => open({ type: 'share' }))}><QrCode />{t('share')}</button>
          {document.fullscreenEnabled && !matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || document.fullscreenElement ? <button onClick={pick(() => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()))}><Expand />{t('fullscreen')}</button> : null}
          <button onClick={pick(() => setFresh(true))}><SquarePlus />{t('newGame')}</button>
          <button onClick={pick(() => open({ type: 'settings' }))}><Settings />{t('settings')}</button>
        </div>
      </>}
      {fresh && <NewGame done={() => setFresh(false)} />}
    </header>
  );
}

function NewGame({ done }: { done: () => void }) {
  const [keep, setKeep] = useState(true);
  return (
    <Modal title={t('newGame')} onClose={done} footer={<button className="primary" onClick={() => { newGame(keep, t('newGame')); done(); }}>{t('startNew')}</button>}>
      <p>{t('newGameText')}</p>
      <Toggle on={keep} onChange={setKeep}>{t('keepFx')}</Toggle>
    </Modal>
  );
}

export function CombatBar() {
  const g = useGame((s) => s.game);
  const [each, setEach] = useState<Scope>('all');
  const on = !!g.combat;
  useEffect(() => {
    if (!on) return;
    setEach('all');
    useUi.setState({ scope: {}, selected: null });
    return () => useUi.setState({ scope: {} });
  }, [on]);
  if (!g.combat) return null;
  const sum = B.attackSummary(g);
  const bodies = Object.values(sum).reduce((n, r) => n + r.bodies, 0);
  const setPerTouch = (v: Scope) => {
    setEach(v);
    useUi.setState({ scope: Object.fromEntries(g.stacks.map((s) => [s.id, v])) });
  };
  return (
    <section className="combat" aria-label={t('attack')}>
      {g.combat.phase === 'declare' ? <>
        <p>{attackPotential(g) || bodies ? t('chooseAttackers') : t('noAttackers')}</p>
        <Seg label={t('amount')} value={each} onChange={setPerTouch} options={[['all', t('all')], [1, '1'], [5, '5']]} />
        <div className="targets" role="radiogroup" aria-label={t('opponents')}>
          {[0, 1, 2].map((i) => (
            <button key={i} role="radio" aria-checked={g.combat!.target === i} onClick={() => useGame.setState({ game: { ...g, combat: { ...g.combat!, target: i } } })}>
              {opponentName(i)}<b>{(sum[i]?.power ?? 0) + (sum[i]?.infect ?? 0)}</b>
              <Extra r={sum[i]} />
            </button>
          ))}
        </div>
        <button className="plain" onClick={() => act(t('attackAll'), B.attackWithAll)}>{t('attackAll')}</button>
        <button className="attack" disabled={!bodies} onClick={() => act(t('hAttack'), B.confirmAttack)}><Swords />{t('attackGo', { n: bodies })}</button>
      </> : <>
        <p>{t('losses')}</p>
        <div className="targets">
          {[0, 1, 2].filter((i) => sum[i]).map((i) => <span key={i}>{opponentName(i)}<b>{sum[i].power + sum[i].infect}</b><Extra r={sum[i]} /></span>)}
        </div>
        <button className="attack" onClick={() => {
          const before = useGame.getState().game.turn.died;
          act(t('hCombat'), B.endCombat);
          const died = useGame.getState().game.turn.died - before;
          if (died) toast(t('wiped', { n: died }));
        }}>{t('endCombat')}</button>
      </>}
    </section>
  );
}

function Extra({ r }: { r?: ReturnType<typeof B.attackSummary>[number] }) {
  if (!r) return null;
  const parts = [r.flying && t('flyingN', { n: r.flying }), r.trample && t('trampleN', { n: r.trample }), r.infect && t('infectN', { n: r.infect })].filter(Boolean);
  return parts.length ? <small>{parts.join(', ')}</small> : null;
}
