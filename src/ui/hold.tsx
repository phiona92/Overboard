import { useEffect, useRef } from 'react';
import type { ButtonHTMLAttributes } from 'react';

/** A button that repeats while it is held, for numbers that change by more than a few. */
export function Hold({ onStep, ...rest }: { onStep: () => void } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'>) {
  const step = useRef(onStep), held = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  step.current = onStep;
  const stop = () => clearTimeout(timer.current);
  useEffect(() => stop, []);
  const start = () => {
    held.current = false;
    stop();
    let wait = 130;
    const again = () => { held.current = true; step.current(); wait = Math.max(45, wait * 0.94); timer.current = setTimeout(again, wait); };
    timer.current = setTimeout(again, 420);
  };
  return <button type="button" {...rest} onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
    onClick={() => { stop(); if (held.current) held.current = false; else step.current(); }} />;
}
