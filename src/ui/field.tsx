import { Delete, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import { locale, t } from '../i18n.ts';
import { useSeat, useSeatUi, useShared } from './seat.tsx';

type Mode = 'text' | 'number';
interface Keys { key: (k: string) => void; back: () => void; enter?: () => void; mode: Mode }
const fields = new Map<string, RefObject<Keys>>();
/** A real keyboard belongs to whoever chose a field last. */
let latest = '';

/** Connects a component to the keyboard drawn inside its seat. */
export function useKeys<E extends HTMLElement>(keys: Keys) {
  const id = useId(), seat = useSeat(), active = useSeatUi().field === id;
  const now = useRef(keys), el = useRef<E>(null);
  now.current = keys;
  useEffect(() => {
    fields.set(id, now);
    return () => { fields.delete(id); if (seat.ui()?.field === id) seat.setUi({ field: null }); };
  }, [id, seat]);
  // The keyboard takes room, so the field may have to move up. Offsets instead of scrollIntoView, because the seat can be turned.
  useEffect(() => {
    const body = el.current?.closest<HTMLElement>('.modal-body');
    if (!active || !body || !el.current) return;
    let y = 0;
    for (let e: HTMLElement | null = el.current; e && e !== body; e = e.offsetParent as HTMLElement | null) { if (!body.contains(e)) break; y += e.offsetTop; }
    if (body.offsetParent === el.current.offsetParent) y -= body.offsetTop;
    if (y < body.scrollTop || y + el.current.offsetHeight > body.scrollTop + body.clientHeight) body.scrollTop = Math.max(0, y - 8);
  }, [active]);
  const choose = () => { latest = id; seat.setUi({ field: id }); };
  return { active, choose, el };
}

interface FieldProps {
  value: string; onChange: (v: string) => void; label: string; placeholder?: string; mode?: Mode; search?: boolean; autoFocus?: boolean; onEnter?: () => void; lines?: number; className?: string; children?: ReactNode;
}

/** A text field: the system's own for a single player, otherwise one that opens the keyboard in the player's seat. */
export function Field(p: FieldProps) {
  return useShared() ? <SeatField {...p} /> : <NativeField {...p} />;
}

function NativeField({ value, onChange, label, placeholder, mode, search, autoFocus, onEnter, lines, className = 'text' }: FieldProps) {
  if (lines) return <textarea rows={lines} className={className} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={label} />;
  return <input type={search ? 'search' : 'text'} className={className} inputMode={mode === 'number' ? 'numeric' : undefined} value={value} autoFocus={autoFocus} autoCorrect="off" spellCheck={false}
    onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && onEnter) { e.preventDefault(); onEnter(); } }} placeholder={placeholder} aria-label={label} />;
}

function SeatField({ value, onChange, label, placeholder, mode = 'text', onEnter, className = 'text' }: FieldProps) {
  const { active, choose, el } = useKeys<HTMLButtonElement>({ mode, enter: onEnter, key: (k) => onChange(value + k), back: () => onChange([...value].slice(0, -1).join('')) });
  return (
    <button ref={el} type="button" className={`${className} field`} data-active={active || undefined} onClick={choose} aria-label={`${label}: ${value || placeholder || ''}`}>
      {value ? <span>{value}</span> : <em>{active ? '' : placeholder}</em>}{active && <i className="caret" aria-hidden />}
    </button>
  );
}

const LETTERS = { de: ['qwertzuiopü', 'asdfghjklöä', 'yxcvbnmß'], en: ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'] };
const DIGITS = ['1234567890', '/+−-\',.:()'];

export function Keyboard() {
  const seat = useSeat(), id = useSeatUi().field;
  const [upper, setUpper] = useState(false);
  const [digits, setDigits] = useState(false);
  const field = id ? fields.get(id)?.current : undefined;
  const send = (fn: (k: Keys) => void) => { const k = id && fields.get(id)?.current; if (k) fn(k); };
  const press = (c: string) => { send((k) => k.key(upper ? c.toUpperCase() : c)); setUpper(false); };
  const done = () => { send((k) => k.enter?.()); seat.setUi({ field: null }); };
  useEffect(() => {
    if (!id) return;
    const on = (e: KeyboardEvent) => {
      if (latest !== id || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA/.test((e.target as HTMLElement).tagName)) return;
      if (e.key === 'Backspace') send((k) => k.back());
      else if (e.key === 'Enter') done();
      else if (e.key.length === 1) send((k) => k.key(e.key));
      else return;
      e.preventDefault();
    };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, [id]);
  if (!id) return null;
  const back = <button className="wide" onClick={() => send((k) => k.back())} aria-label={t('erase')}><Delete /></button>;
  const ok = <button className="wide go" onClick={done}>{t('done')}</button>;
  if (field?.mode === 'number') {
    return <div className="kb" role="group" aria-label={t('keyboard')}><div>{[...'12345'].map((c) => <button key={c} onClick={() => press(c)}>{c}</button>)}{back}</div>
      <div>{[...'67890'].map((c) => <button key={c} onClick={() => press(c)}>{c}</button>)}<button onClick={() => press('−')}>±</button>{ok}</div></div>;
  }
  const rows = digits ? DIGITS : LETTERS[locale()];
  return (
    <div className="kb" role="group" aria-label={t('keyboard')}>
      {rows.map((r, n) => <div key={r}>
        {n === rows.length - 1 && !digits && <button className="wide" aria-pressed={upper} onClick={() => setUpper(!upper)} aria-label={t('shift')}>⇧</button>}
        {[...r].map((c) => <button key={c} onClick={() => press(c)}>{upper && c !== 'ß' ? c.toUpperCase() : c}</button>)}
        {n === rows.length - 1 && back}
      </div>)}
      <div><button className="wide" onClick={() => setDigits(!digits)}>{digits ? 'abc' : '123'}</button><button className="space" onClick={() => press(' ')}>{t('space')}</button>{!digits && <button onClick={() => press('/')}>/</button>}{ok}
        <button className="wide" onClick={() => seat.setUi({ field: null })} aria-label={t('hideKeys')}><X /></button></div>
    </div>
  );
}
