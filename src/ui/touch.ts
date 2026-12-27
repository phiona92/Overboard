/**
 * Browsers only turn a touch into a click while it is the only one, so with several players tapping at
 * once most taps would get lost. As soon as fingers overlap, each one is followed here and clicks by itself.
 */
const PRESSABLE = 'button, a[href], summary, label, input, textarea';
const SLACK = 16;

export function watchTouches(root: HTMLElement): () => void {
  const down = new Map<number, { el: HTMLElement; x: number; y: number; several: boolean }>();
  /** Clicked here already: should the browser send its own click after all, it must not count twice. */
  let done: { el: HTMLElement; until: number }[] = [];
  let fingers = 0, own = false;

  const press = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') return;
    fingers++;
    if (fingers > 1) down.forEach((d) => { d.several = true; });
    const el = (e.target as Element).closest<HTMLElement>(PRESSABLE);
    if (el) down.set(e.pointerId, { el, x: e.clientX, y: e.clientY, several: fingers > 1 });
  };
  const lift = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') return;
    fingers = Math.max(0, fingers - 1);
    const d = down.get(e.pointerId);
    down.delete(e.pointerId);
    if (!d?.several || e.type === 'pointercancel' || Math.hypot(e.clientX - d.x, e.clientY - d.y) > SLACK || !d.el.isConnected) return;
    done = [...done.filter((x) => x.until > Date.now()), { el: d.el, until: Date.now() + 500 }];
    if (d.el.matches('input, textarea')) d.el.focus();
    own = true;
    d.el.click();
    own = false;
  };
  const click = (e: MouseEvent) => {
    if (own || !e.isTrusted) return;
    const twin = done.find((x) => x.until > Date.now() && x.el.contains(e.target as Node));
    if (!twin) return;
    done = done.filter((x) => x !== twin);
    e.stopPropagation();
    e.preventDefault();
  };
  // Two fingers on one screen are two people here, never a zoom.
  const still = (e: Event) => e.preventDefault();
  const menu = (e: Event) => { if ((e as PointerEvent).pointerType !== 'mouse' && !(e.target as Element).closest('input, textarea, a')) e.preventDefault(); };
  root.addEventListener('pointerdown', press, true);
  addEventListener('pointerup', lift, true);
  addEventListener('pointercancel', lift, true);
  root.addEventListener('click', click, true);
  root.addEventListener('contextmenu', menu);
  document.addEventListener('gesturestart', still);
  return () => {
    root.removeEventListener('pointerdown', press, true);
    removeEventListener('pointerup', lift, true);
    removeEventListener('pointercancel', lift, true);
    root.removeEventListener('click', click, true);
    root.removeEventListener('contextmenu', menu);
    document.removeEventListener('gesturestart', still);
  };
}
