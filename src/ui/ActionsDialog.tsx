import { useState } from 'react';
import * as B from '../domain/board.ts';
import { COMMON_KEYWORDS, countOf, faceOf, stats } from '../domain/tokens.ts';
import type { Game } from '../domain/types.ts';
import { PLUS } from '../domain/types.ts';
import { counterLabel, kwLabel, t } from '../i18n.ts';
import { cardName } from '../names.ts';
import { Modal, Seg, Stepper } from './controls.tsx';
import { KindPicker } from './Counters.tsx';
import { useGame, useSeat } from './seat.tsx';

type Who = 'creatures' | 'attack' | 'all' | `sub:${string}`;

export function ActionsDialog() {
  const seat = useSeat(), g = useGame();
  const [who, setWho] = useState<Who>(g.combat ? 'attack' : 'creatures');
  const [kind, setKind] = useState(PLUS);
  const [amount, setAmount] = useState(1);
  const [x, setX] = useState(1);
  const [how, setHow] = useState<B.Wipe>('destroy');
  const [kinds, setKinds] = useState(false);

  const pickFor = (h: Game, w: Who = who) => w === 'all' ? (s: Game['stacks'][number]) => !s.phased
    : B.filterPick(h, { type: 'creature', attacking: w === 'attack', ...(w.startsWith('sub:') ? { sub: [w.slice(4)] } : {}) });
  // Opens with what is already active, so a chosen keyword stays lit until the turn ends.
  const pick = pickFor(g);
  const now = B.sharedBonus(g, pick);
  const [draft, setDraft] = useState<B.Bonus>(now);
  const choose = (w: Who) => { setWho(w); setDraft(B.sharedBonus(g, pickFor(g, w))); };
  const added = draft.kw.filter((k) => !now.kw.includes(k));
  const dropped = now.kw.filter((k) => !draft.kw.includes(k));
  const changed = draft.p !== now.p || draft.t !== now.t || added.length > 0 || dropped.length > 0;
  const hit = g.stacks.filter(pick);
  const innate = (k: string) => hit.length > 0 && hit.every((s) => stats(g, s).kw.includes(k));
  const n = hit.reduce((a, s) => a + s.count, 0);
  const subs = [...new Set(g.stacks.flatMap((s) => (/creature/i.test(faceOf(g, s).type) ? (faceOf(g, s).type.split('—')[1]?.trim().split(/\s+/) ?? []) : [])))];
  const creatures = countOf(g, 'creature');
  const run = (label: string, fn: (h: Game) => Game) => { seat.act(label, fn); seat.close(); };
  const wipe = () => {
    const before = g.turn.died;
    seat.act(t('wipe'), (h) => B.wipe(h, how, x, pickFor(h)));
    seat.toast(t('wiped', { n: seat.game().turn.died - before }), true);
    seat.close();
  };

  const ways: [B.Wipe, string][] = [['destroy', t('destroy')], ['damage', t('dealDamage')], ['shrink', t('shrink')], ['sac', t('sacrifice')], ['exile', t('exile')]];

  return (
    <Modal fit title={t('board')} action={
      <button className="primary" disabled={!n || !changed} onClick={() => run(t('pump'), (h) => B.pumpAll(h, pickFor(h), draft.p - now.p, draft.t - now.t, added, dropped))}>{t('applyBonus')}</button>
    }>
      <div className="who" role="radiogroup" aria-label={t('actWho')}>
        <strong>{t('affects', { n })}</strong>
        {([['creatures', t('whoAll')], ['all', t('whoEverything')], ...(g.combat ? [['attack', t('whoAttack')]] : []), ...subs.map((s) => [`sub:${s}`, cardName(s)])] as [Who, string][]).map(([v, l]) => (
          <button key={v} role="radio" className="pill" aria-checked={who === v} onClick={() => choose(v)}>{l}</button>
        ))}
      </div>
      <div className="halves">
        <section>
          <h3>{t('pump')}</h3>
          <div className="inline">
            <Stepper signed label={t('power')} value={draft.p} onChange={(p) => setDraft({ ...draft, p })} />
            <Stepper signed label={t('toughness')} value={draft.t} onChange={(v) => setDraft({ ...draft, t: v })} />
            <button className="pill" onClick={() => setDraft({ ...draft, p: now.p + creatures, t: now.t + creatures })}>{t('pumpX', { n: creatures })}</button>
          </div>
          <div className="wrap">
            {COMMON_KEYWORDS.map((k) => {
              const on = draft.kw.includes(k);
              return <button key={k} className={!on && innate(k) && !now.kw.includes(k) ? 'pill has' : 'pill'} aria-pressed={on} onClick={() => setDraft({ ...draft, kw: on ? draft.kw.filter((y) => y !== k) : [...draft.kw, k] })}>{kwLabel(k)}</button>;
            })}
          </div>
        </section>
        <section>
          <h3>{t('counters')}</h3>
          <div className="inline">
            <Stepper label={t('putCounters')} min={1} value={amount} onChange={setAmount} />
            <button className="pill" aria-expanded={kinds} onClick={() => setKinds(!kinds)}>{counterLabel(kind)}</button>
            <button className="plain" disabled={!n} onClick={() => run(t('putCounters'), (h) => B.countersOnAll(h, pickFor(h), kind, amount))}>{t('putCounters')}</button>
            <button className="plain" title={t('prolifHint')} onClick={() => run(t('proliferate'), (h) => B.proliferate(h))}>{t('proliferate')}</button>
          </div>
          {kinds && <KindPicker skip={[kind]} onPick={(k) => { setKind(k); setKinds(false); }} />}
          <h3>{t('state')}</h3>
          <div className="inline">
            <button className="plain" onClick={() => run(t('tapAll'), (h) => B.mutateAll(h, pickFor(h), () => ({ tapped: true })))}>{t('tapAll')}</button>
            <button className="plain" onClick={() => run(t('untapAll'), (h) => B.untapWhere(h, pickFor(h)))}>{t('untapAll')}</button>
            <button className="plain" onClick={() => run(t('phaseOut'), (h) => B.mutateAll(h, pickFor(h), () => ({ phased: true, atk: null })))}>{t('phaseOut')}</button>
          </div>
          <h3>{t('wipe')}</h3>
          <Seg label={t('wipe')} value={how} onChange={setHow} options={ways} />
          <div className="inline">
            {(how === 'damage' || how === 'shrink') && <Stepper label="X" min={1} value={x} onChange={setX} />}
            <button className="danger" disabled={!n} onClick={wipe}>{ways.find(([w]) => w === how)![1]}: {n} {t('tokens')}</button>
          </div>
        </section>
      </div>
    </Modal>
  );
}
