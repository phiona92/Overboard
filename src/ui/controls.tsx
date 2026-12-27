import { Delete, Minus, Plus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { t } from '../i18n.ts';
import { Keyboard, useKeys } from './field.tsx';
import { Hold } from './hold.tsx';
import { useSeat, useSeatUi, useShared } from './seat.tsx';

/** Open dialogs, the newest last: Escape closes that one. */
const stack: { close: () => void }[] = [];

/** Stays inside the seat of its player: in the middle for a lone player, filling the seat when several share the screen. */
export function Modal({ title, children, footer, action, wide, fit, strip, onClose }: { title: ReactNode; children: ReactNode; footer?: ReactNode; /** Main button, always in view next to the close button. */ action?: ReactNode; wide?: boolean; /** As wide as "wide", but only as tall as its content. */ fit?: boolean; /** While the seat's keyboard is open, results lie in one row that scrolls sideways. */ strip?: boolean; onClose?: () => void }) {
  const seat = useSeat(), shared = useShared(), typing = !!useSeatUi().field;
  const ref = useRef<HTMLElement>(null);
  const close = onClose ?? seat.close;
  const now = useRef(close);
  now.current = close;
  useEffect(() => {
    const me = { close: () => now.current() };
    const before = document.activeElement as HTMLElement | null;
    stack.push(me);
    if (!ref.current!.contains(before)) ref.current!.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && stack.at(-1) === me) { e.preventDefault(); me.close(); } };
    addEventListener('keydown', key);
    return () => { stack.splice(stack.indexOf(me), 1); removeEventListener('keydown', key); if (before?.isConnected) before.focus({ preventScroll: true }); };
  }, []);
  return (
    <div className={shared ? `veil full${typing && strip ? ' strip' : ''}` : 'veil'} onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <section ref={ref} role="dialog" aria-modal="true" tabIndex={-1} className={fit ? 'modal fit' : wide ? 'modal wide' : 'modal'}>
        <header className="modal-head">
          <h2>{title}</h2>
          {action}
          <button className="icon" onClick={close} aria-label={t('close')}><X /></button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && !typing && <footer className="modal-foot">{footer}</footer>}
        {shared && <Keyboard />}
      </section>
    </div>
  );
}

interface StepperProps { value: number; onChange: (n: number) => void; min?: number; max?: number; label: string; signed?: boolean }

export function Stepper({ value, onChange, min = -999, max = 99999, label, signed }: StepperProps) {
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  const shown = signed && value > 0 ? `+${value}` : `${value}`.replace('-', '−');
  const Middle = useShared() ? SeatNumber : NativeNumber;
  return (
    <span className="stepper" role="group" aria-label={label}>
      <Hold onStep={() => onChange(clamp(value - 1))} disabled={value <= min} aria-label={`${label} −1`}><Minus /></Hold>
      <Middle value={value} shown={shown} label={label} negative={min < 0} onChange={(n) => onChange(clamp(n))} />
      <Hold onStep={() => onChange(clamp(value + 1))} disabled={value >= max} aria-label={`${label} +1`}><Plus /></Hold>
    </span>
  );
}

interface NumberProps { value: number; shown: string; label: string; negative: boolean; onChange: (n: number) => void }

function NativeNumber({ value, shown, label, negative, onChange }: NumberProps) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      inputMode={negative ? 'text' : 'numeric'}
      aria-label={label}
      value={draft ?? shown}
      onFocus={(e) => { setDraft(`${value}`); const el = e.target; requestAnimationFrame(() => el.select()); }}
      onChange={(e) => {
        setDraft(e.target.value);
        const n = parseInt(e.target.value.replace('−', '-'), 10);
        if (!Number.isNaN(n)) onChange(n);
      }}
      onBlur={() => setDraft(null)}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
    />
  );
}

/** The first digit replaces the number, as it would with everything selected. */
function SeatNumber({ value, shown, label, onChange }: NumberProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const type = (s: string) => { setDraft(s); onChange(parseInt(s, 10) || 0); };
  const { active, choose, el } = useKeys<HTMLButtonElement>({
    mode: 'number',
    key: (k) => { if (k === '−' || k === '-') { onChange(-value); setDraft(null); } else if (/\d/.test(k)) type((draft ?? '') + k); },
    back: () => type((draft ?? `${value}`).slice(0, -1)),
  });
  useEffect(() => { if (!active) setDraft(null); }, [active]);
  return <button ref={el} className="number" data-active={active || undefined} onClick={() => { setDraft(null); choose(); }} aria-label={`${label}: ${shown}`}>{shown}</button>;
}

export function Seg<T extends string | number>({ value, options, onChange, label }: { value: T; options: [T, ReactNode][]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} role="radio" aria-checked={v === value} onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  );
}

export function Toggle({ on, onChange, children }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return <button className="toggle" role="switch" aria-checked={on} onClick={() => onChange(!on)}><i aria-hidden />{children}</button>;
}

export function Row({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return <div className="row"><div className="row-label">{label}{hint && <small>{hint}</small>}</div><div className="row-ctl">{children}</div></div>;
}

/** Big keys: faster and safer mid-game than the system keyboard. */
export function NumberPad({ start, max = 99999, children }: { start: number; max?: number; children: (n: number) => ReactNode }) {
  const [text, setText] = useState('');
  const n = text === '' ? start : Math.min(max, parseInt(text, 10));
  const key = (d: string) => setText((x) => String(Math.min(max, parseInt(x + d, 10))));
  return (
    <div className="pad">
      <div className="pad-side">
        <output className={text === '' ? 'pad-out ghost' : 'pad-out'}>{n}</output>
        <div className="pad-step">
          <button onClick={() => setText(String(Math.max(0, n - 1)))} aria-label="−1"><Minus /></button>
          <button onClick={() => setText(String(Math.min(max, n + 1)))} aria-label="+1"><Plus /></button>
        </div>
        <div className="pad-go">{children(n)}</div>
      </div>
      <div className="pad-keys">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((d) => <button key={d} onClick={() => key(d)}>{d}</button>)}
        <button disabled={text === ''} onClick={() => setText(text.slice(0, -1))} aria-label={t('deleteDigit')}><Delete /></button>
      </div>
    </div>
  );
}

export function useDebounced<T>(v: T, ms: number): T {
  const [d, set] = useState(v);
  useEffect(() => {
    const id = setTimeout(() => set(v), ms);
    return () => clearTimeout(id);
  }, [v, ms]);
  return d;
}

export function useSize<E extends HTMLElement>() {
  const ref = useRef<E>(null);
  const [size, set] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth - (parseFloat(getComputedStyle(el).paddingLeft) || 0), h = el.clientHeight;
      set((s) => (s.w === w && s.h === h ? s : { w, h }));
    };
    const o = new ResizeObserver(measure);
    o.observe(el);
    // iPadOS reports the final size only after its turning animation, sometimes without another resize.
    let timers: ReturnType<typeof setTimeout>[] = [];
    const settle = () => {
      timers.forEach(clearTimeout);
      timers = [0, 150, 400, 900].map((ms) => setTimeout(measure, ms));
    };
    const events: [EventTarget | null, string][] = [[window, 'resize'], [window, 'orientationchange'], [window.visualViewport, 'resize'], [document, 'fullscreenchange']];
    events.forEach(([t, name]) => t?.addEventListener(name, settle));
    return () => {
      o.disconnect();
      timers.forEach(clearTimeout);
      events.forEach(([t, name]) => t?.removeEventListener(name, settle));
    };
  }, []);
  return [ref, size] as const;
}
