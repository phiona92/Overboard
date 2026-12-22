import { Plus, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { uid } from '../domain/board.ts';
import { PRESETS } from '../domain/presets.ts';
import type { Preset } from '../domain/presets.ts';
import { COMMON_KEYWORDS } from '../domain/tokens.ts';
import type { Effect, Game } from '../domain/types.ts';
import { effectsOf, useLibrary } from '../data/library.ts';
import { counterLabel, kwLabel, t } from '../i18n.ts';
import { act, useGame } from '../store.ts';
import { Modal, Row, Stepper, Toggle } from './controls.tsx';

const COLOR: Record<string, string> = { W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green', C: 'colorless' };

export function describe(e: Preset): string {
  const f = e.filter;
  const what = [f.color && COLOR[f.color], f.sub?.join(' / '), !f.sub && f.type !== 'creature' && f.type].filter(Boolean).join(' ');
  const to = what ? ` (${what})` : '';
  const kind = f.counter ? ` ${counterLabel(f.counter)}` : '';
  const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);
  switch (e.kind) {
    case 'token': return t(e.op === 'x' ? 'dToken' : 'dTokenAdd', { n: e.n ?? 2 }) + (what ? to : f.type ? ` (${t('creatures')})` : '');
    case 'counter': return t(e.op === 'x' ? 'dCounter' : 'dCounterAdd', { n: e.op === 'x' ? e.n ?? 2 : signed(e.n ?? 1) }) + (kind ? `:${kind}` : '') + to;
    case 'trio': return t('dTrio');
    case 'extra': return t(e.extra!.per === 'event' ? 'dExtraE' : 'dExtraT', { name: e.extra!.name }) + to;
    case 'swap': return t('dSwap', { name: e.extra!.name }) + to;
    case 'etb': return t('dEtb');
    case 'anthem': return [e.p || e.t ? `+${e.p}/+${e.t}` : '', ...(e.kw ?? []).map(kwLabel)].filter(Boolean).join(', ') + (what ? to : ` (${t('fxFilterAll')})`);
  }
}

const same = (a: Preset, b: Preset) => a.name === b.name && a.kind === b.kind && a.extra?.name === b.extra?.name;

export function EffectsDialog() {
  const g = useGame((s) => s.game);
  const anthems = useLibrary((s) => s.anthems);
  const [q, setQ] = useState('');
  const [own, setOwn] = useState(false);
  const names = useMemo(() => {
    const all = [...new Set([...PRESETS.map((p) => p.name), ...Object.keys(anthems)])];
    const w = q.trim().toLowerCase();
    if (!w) return [...new Set(PRESETS.map((p) => p.name))].slice(0, 5);
    return all.filter((n) => n.toLowerCase().includes(w)).sort((a, b) => Number(b.toLowerCase().startsWith(w)) - Number(a.toLowerCase().startsWith(w)) || a.localeCompare(b)).slice(0, 14);
  }, [q, anthems]);

  const edit = (fn: (l: Effect[]) => Effect[]) => act(t('hFx'), (x) => ({ ...x, effects: fn(x.effects) }));
  const add = (list: Preset[]) => edit((l) => [
    ...l.map((e) => (list.some((p) => same(e, p)) ? { ...e, on: true } : e)),
    ...list.filter((p) => !l.some((e) => same(e, p))).map((p): Effect => ({ ...p, id: uid(), on: true, copies: 1 })),
  ]);
  // Two effects of one card share the switch and the number of copies.
  const groups = [...new Set(g.effects.map((e) => (e.kind === 'swap' ? `${e.name}|${e.extra?.name}` : e.name)))]
    .map((k) => g.effects.filter((e) => (e.kind === 'swap' ? `${e.name}|${e.extra?.name}` : e.name) === k));
  const all = (ids: string[], p: Partial<Effect>) => edit((l) => l.map((e) => (ids.includes(e.id) ? { ...e, ...p } : e)));

  return (
    <Modal title={t('effects')}>
      {!groups.length && <p className="note">{t('fxEmpty')}</p>}
      <ul className="fx">
        {groups.map((es) => {
          const e = es[0];
          const ids = es.map((y) => y.id);
          return (
            <li key={e.id} className={e.on ? '' : 'off'}>
              <Toggle on={e.on} onChange={(on) => all(ids, { on })}><span><strong>{e.name}</strong><small>{es.map(describe).join('; ')}</small></span></Toggle>
              {e.on && <Stepper label={`${t('fxCopies')}: ${e.name}`} min={1} max={20} value={e.copies} onChange={(copies) => all(ids, { copies })} />}
              <button className="icon" onClick={() => edit((l) => l.filter((y) => !ids.includes(y.id)))} aria-label={`${t('remove')}: ${e.name}`}><Trash2 /></button>
            </li>
          );
        })}
      </ul>
      <label className="search"><Search aria-hidden /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('fxSearch')} aria-label={t('fxSearch')} spellCheck={false} /></label>
      <ul className="fx-hits">
        {names.map((n) => (
          <li key={n}><button onClick={() => { add(n.startsWith('Jinnie Fay') ? effectsOf(n).slice(0, 1) : effectsOf(n)); setQ(''); }}><Plus /><span><strong>{n}</strong><small>{effectsOf(n).map(describe).join('; ')}</small></span></button></li>
        ))}
      </ul>
      {own ? <OwnBonus add={(p) => { edit((l) => [...l, { ...p, id: uid(), on: true, copies: 1 }]); setOwn(false); }} /> : <button className="plain" onClick={() => setOwn(true)}><Plus />{t('fxOwn')}</button>}
      <h3>{t('fxPaper')}</h3>
      <p className="note">{t('fxPaperHint')}</p>
      {(['creature', 'artifact'] as const).map((k) => (
        <Row key={k} label={t(k === 'creature' ? 'creatures' : 'artifacts')}>
          <Stepper label={t(k === 'creature' ? 'creatures' : 'artifacts')} min={0} value={g.offboard[k]} onChange={(v) => act(t('fxPaper'), (x: Game) => ({ ...x, offboard: { ...x.offboard, [k]: v } }))} />
        </Row>
      ))}
    </Modal>
  );
}

function OwnBonus({ add: done }: { add: (p: Preset) => void }) {
  const [b, set] = useState({ p: 1, t: 1, sub: '', kw: [] as string[] });
  const name = `${b.sub.trim() || t('whoAll')} ${b.p >= 0 ? '+' : ''}${b.p}/${b.t >= 0 ? '+' : ''}${b.t}`;
  return (
    <div className="form boxed">
      <div className="pair"><Stepper signed label={t('power')} value={b.p} onChange={(p) => set({ ...b, p })} /><Stepper signed label={t('toughness')} value={b.t} onChange={(v) => set({ ...b, t: v })} /></div>
      <label>{t('fxSub')}<input value={b.sub} onChange={(e) => set({ ...b, sub: e.target.value })} placeholder="Elemental" /></label>
      <div className="wrap">{COMMON_KEYWORDS.map((k) => <button key={k} className="pill" aria-pressed={b.kw.includes(k)} onClick={() => set({ ...b, kw: b.kw.includes(k) ? b.kw.filter((y) => y !== k) : [...b.kw, k] })}>{kwLabel(k)}</button>)}</div>
      <button className="primary" onClick={() => done({ name, kind: 'anthem', filter: { type: 'creature', ...(b.sub.trim() ? { sub: b.sub.trim().split(/[\s,]+/) } : {}) }, p: b.p, t: b.t, ...(b.kw.length ? { kw: b.kw } : {}) })}>{t('fxAdd')}</button>
    </div>
  );
}
