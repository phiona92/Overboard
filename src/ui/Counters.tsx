import { useState } from 'react';
import { COMMON_KEYWORDS } from '../domain/tokens.ts';
import { MINUS, PLUS } from '../domain/types.ts';
import { counterLabel, t } from '../i18n.ts';
import { Stepper } from './controls.tsx';
import { Field } from './field.tsx';

const KINDS = [PLUS, MINUS, 'stun', 'shield', 'loyalty', 'oil', 'charge'];

export function KindPicker({ skip, onPick }: { skip: string[]; onPick: (k: string) => void }) {
  const [more, setMore] = useState(false);
  const [own, setOwn] = useState('');
  const list = [...KINDS, ...(more ? COMMON_KEYWORDS : [])].filter((k) => !skip.includes(k));
  return (
    <div className="wrap">
      {list.map((k) => <button key={k} className="pill" onClick={() => onPick(k)}>{counterLabel(k)}</button>)}
      {!more ? <button className="pill" onClick={() => setMore(true)}>{t('otherCounter')}</button> : (
        <Field value={own} onChange={setOwn} onEnter={() => { if (own.trim()) { onPick(own.trim().toLowerCase()); setOwn(''); } }} placeholder={t('otherCounter')} label={t('otherCounter')} />
      )}
    </div>
  );
}

export function CounterEditor({ value, onChange }: { value: Record<string, number>; onChange: (v: Record<string, number>) => void }) {
  const [adding, setAdding] = useState(false);
  const shown = Object.keys(value).length ? Object.keys(value) : [PLUS];
  return (
    <div className="counters">
      {shown.map((k) => (
        <div key={k}><span>{counterLabel(k)}</span><Stepper label={counterLabel(k)} min={0} value={value[k] ?? 0} onChange={(n) => onChange({ ...value, [k]: n })} /></div>
      ))}
      {adding ? <KindPicker skip={shown} onPick={(k) => { onChange({ ...value, [k]: 1 }); setAdding(false); }} /> : <button className="pill" onClick={() => setAdding(true)}>{t('addCounter')}</button>}
    </div>
  );
}
