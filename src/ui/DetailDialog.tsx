import { Copy, Eye, FlipHorizontal2, LogOut, RotateCcw, RotateCw, Skull, Trash2 } from 'lucide-react';
import { useState } from 'react';
import * as B from '../domain/board.ts';
import { COMMON_KEYWORDS, faceOf, isCreature, stats } from '../domain/tokens.ts';
import type { Game, Leave, Stack } from '../domain/types.ts';
import { findToken, full, slim } from '../data/library.ts';
import { counterLabel, kwLabel, t } from '../i18n.ts';
import { faceName } from '../names.ts';
import { PrintPicker } from './AddDialog.tsx';
import { FaceArt, Origin } from './Card.tsx';
import { Modal, Row, Seg, Stepper, Toggle } from './controls.tsx';
import { KindPicker } from './Counters.tsx';
import { leave } from './actions.ts';
import { useGame, useSeat } from './seat.tsx';

export function DetailDialog({ id: first, n: start }: { id: string; n: number }) {
  const seat = useSeat(), g = useGame();
  const [id, setId] = useState(first);
  const [want, setWant] = useState(start);
  const [adding, setAdding] = useState(false);
  const [prints, setPrints] = useState(false);
  const [copies, setCopies] = useState(1);
  const [eot, setEot] = useState(true);
  const [fx, setFx] = useState(true);
  const s = g.stacks.find((x) => x.id === id);
  if (!s) return <Modal title={t('removeTitle')}><p>{t('gone')}</p></Modal>;

  const n = Math.min(want, s.count);
  const f = faceOf(g, s), name = faceName(f);
  const def = g.defs[s.def];
  const x = stats(g, s);
  const creature = isCreature(g, s);
  // The dialog keeps following the tokens it changed, also after they split off or merged.
  const run = (label: string, fn: (g: Game) => B.Mutation) => {
    const to = seat.actOn(label, fn);
    if (to) { setId(to); setWant(n); }
  };
  const change = (p: (s: Stack) => Partial<Stack>) => run(t('hChange', { name }), (h) => B.mutate(h, s.id, n, p));
  const counter = (k: string, by: number) => run(t('hCounter', { name, c: `${by > 0 ? '+' : '−'}${Math.abs(by)} ${counterLabel(k)}` }), (h) => B.addCounters(h, s.id, n, k, by, fx && by > 0));
  const go = (cause: B.Cause) => { leave(seat, s, n, cause); if (n === s.count) seat.close(); };
  const copy = () => {
    seat.act(t('hCreate', { n: copies, name }), (h) => {
      const r = B.copyRequest(h, s, copies);
      return B.create(h, r, B.planCreate(h, r, (q) => { const d = findToken(q); return d && slim(d); }));
    });
    seat.toast(t('entersToast', { n: name }));
  };
  const hasFx = g.effects.some((e) => e.on && e.kind === 'counter');
  const kwOn = (k: string) => (eot ? s.tkw : s.kw).includes(k);

  return (
    <Modal wide title={<>{name}{x.creature && <b className="title-pt">{x.p}/{x.t}</b>}</>}
      footer={<div className="exits">
        <button className="danger" onClick={() => go(creature ? 'die' : 'sac')}><Skull />{t(creature ? 'dies' : 'sacrifice')}</button>
        {creature && <button className="plain" onClick={() => go('sac')}><Trash2 />{t('sacrifice')}</button>}
        <button className="plain" onClick={() => go('gone')}><LogOut />{t('bounce')}</button>
      </div>}>
      <div className="setup">
        <div className="setup-card">
          <FaceArt face={f} print={s.print} index={s.face} size="display" />
          <Origin type={f.type} copy={def.kind === 'card'} change={def.change} base={s.base} />
          {def.faces.length > 1 && <button className="plain" onClick={() => change((q) => ({ face: q.face ? 0 : 1 }))}><FlipHorizontal2 />{t('transform')}</button>}
          <details><summary>{t('rules')}</summary><p>{f.text || t('noRules')}</p></details>
        </div>
        <div className="setup-form">
          {s.count > 1 && <Row label={t('amount')} hint={t('of', { n, m: s.count })}>
            <Stepper label={t('amount')} min={1} max={s.count} value={n} onChange={setWant} />
            <button className="pill" aria-pressed={n === s.count} onClick={() => setWant(s.count)}>{t('all')}</button>
          </Row>}
          <Row label={t('state')}>
            <div className="wrap">
              <button className="pill" onClick={() => run(t(s.tapped ? 'hUntap' : 'hTap', { name, n }), (h) => B.setTapped(h, s.id, n, !s.tapped))}>{s.tapped ? <RotateCcw /> : <RotateCw />}{t(s.tapped ? 'untap' : 'tap')}</button>
              {creature && <button className="pill" aria-pressed={s.sick} onClick={() => change((q) => ({ sick: !q.sick }))}>{t('sick')}</button>}
              <button className="pill" aria-pressed={s.phased} onClick={() => change((q) => ({ phased: !q.phased, atk: null }))}><Eye />{t('phasedOut')}</button>
              <button className="pill" aria-pressed={!!s.pin} onClick={() => change((q) => ({ pin: q.pin ? null : B.uid() }))}>{t('pin')}</button>
              {!/creature/i.test(f.type) && <button className="pill" aria-pressed={s.animated} onClick={() => change((q) => ({ animated: !q.animated }))}>{t('animated')}</button>}
            </div>
          </Row>
          <Row label={t('counters')}>
            <div className="counters">
              {Object.entries(s.counters).map(([k, v]) => (
                <div key={k}><span>{counterLabel(k)}</span>
                  <span className="stepper"><button onClick={() => counter(k, -1)} aria-label={`${counterLabel(k)} −1`}>−</button><output>{v}</output><button onClick={() => counter(k, 1)} aria-label={`${counterLabel(k)} +1`}>+</button></span>
                </div>
              ))}
              {adding ? <KindPicker skip={Object.keys(s.counters)} onPick={(k) => { counter(k, 1); setAdding(false); }} /> : <button className="pill" onClick={() => setAdding(true)}>{t('addCounter')}</button>}
              {hasFx && <Toggle on={fx} onChange={setFx}>{t('withFx')}</Toggle>}
            </div>
          </Row>
          {(creature || f.p !== null) && <>
            <Row label={t('pumpEot')}>
              <Stepper signed label={t('power')} value={s.tp} onChange={(v) => change(() => ({ tp: v }))} />
              <Stepper signed label={t('toughness')} value={s.tt} onChange={(v) => change(() => ({ tt: v }))} />
            </Row>
            <Row label={t('damage')}><Stepper label={t('damage')} min={0} value={s.dmg} onChange={(v) => run(t('hChange', { name }), (h) => B.dealDamage(h, s.id, n, v - s.dmg))} /></Row>
          </>}
          <Row label={t('baseSize')} hint={`${t('printed')}: ${f.p ?? '–'}/${f.t ?? '–'}`}>
            <Stepper label={`${t('baseSize')} ${t('power')}`} min={0} value={x.baseP} onChange={(p) => change(() => ({ base: { p, t: x.baseT } }))} />
            <Stepper label={`${t('baseSize')} ${t('toughness')}`} min={0} value={x.baseT} onChange={(v) => change(() => ({ base: { p: x.baseP, t: v } }))} />
            {s.base && <button className="pill" onClick={() => change(() => ({ base: null }))}>{t('printed')}</button>}
          </Row>
          <Row label={t('keywords')}>
            <Seg label={t('keywords')} value={eot ? 'eot' : 'perm'} options={[['eot', t('eot')], ['perm', t('permanent')]]} onChange={(v) => setEot(v === 'eot')} />
            <div className="wrap">
              {COMMON_KEYWORDS.map((k) => <button key={k} className={x.kw.includes(k) && !kwOn(k) ? 'pill has' : 'pill'} aria-pressed={kwOn(k)} onClick={() => change((q) => {
                const key = eot ? 'tkw' : 'kw';
                return { [key]: q[key].includes(k) ? q[key].filter((y) => y !== k) : [...q[key], k] };
              })}>{kwLabel(k)}</button>)}
            </div>
          </Row>
          <Row label={t('atEnd')}>
            <Seg<Leave | 'no'> label={t('atEnd')} value={s.leave ?? 'no'} options={[['no', t('stays')], ['sac', t('sacrifice')], ['exile', t('exile')]]} onChange={(v) => change(() => ({ leave: v === 'no' ? null : v }))} />
          </Row>
          <Row label={t('copyThis')} hint={t('copyHint')}>
            <Stepper label={t('copyThis')} min={1} value={copies} onChange={setCopies} />
            <button className="plain" onClick={copy}><Copy />{t('copyThis')}</button>
          </Row>
          {def.prints.length > 0 && (prints
            ? <><h3>{t('print')}</h3><PrintPicker def={full(def)} face={s.face} value={s.print} onChange={(print) => change(() => ({ print }))} /></>
            : <button className="plain" onClick={() => setPrints(true)}>{t('changePrint')}</button>)}
        </div>
      </div>
    </Modal>
  );
}
