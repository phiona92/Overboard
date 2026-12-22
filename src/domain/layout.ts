export const RATIO = 63 / 88;
export const RAIL = 62;
/** Five touch targets plus the pile number have to fit next to the card. */
export const MIN_RAIL_CARD = 262;

export interface Grid {
  cols: number;
  cardH: number;
  rail: boolean;
  scroll: boolean;
  /** Height kept free under every card for the note on copies; 0 if no card needs one. */
  foot: number;
}

interface Options { gap?: number; minH?: number; allowRail?: boolean; notes?: boolean }

function best(n: number, w: number, h: number, gap: number, rail: number, foot: number) {
  let r = { cols: 1, cardH: 0 };
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const cw = (w - gap * (cols - 1)) / cols - rail;
    const ch = (h - gap * (rows - 1)) / rows - foot;
    const cardH = Math.min(ch, cw / RATIO);
    if (cardH > r.cardH) r = { cols, cardH };
  }
  return r;
}

/** One line under the card, two where the card is too narrow for it. */
const FOOT = 24;
const FOOT_NARROW = 37;
const NARROW = 190;

/** Largest card size that fits; the rail goes away once its buttons would be too small to hit. */
export function fitGrid(n: number, w: number, h: number, opt: Options = {}): Grid {
  const one = fit(n, w, h, opt, opt.notes ? FOOT : 0);
  return opt.notes && one.cardH * RATIO < NARROW ? fit(n, w, h, opt, FOOT_NARROW) : one;
}

function fit(n: number, w: number, h: number, opt: Options, foot: number): Grid {
  const { gap = 18, minH = 118, allowRail = true } = opt;
  if (n === 0 || w <= 0 || h <= 0) return { cols: 1, cardH: minH, rail: false, scroll: false, foot };
  if (allowRail) {
    const r = best(n, w, h, gap, RAIL, foot);
    if (r.cardH >= MIN_RAIL_CARD) return { cols: r.cols, cardH: r.cardH, rail: true, scroll: false, foot };
  }
  const r = best(n, w, h, gap, 0, foot);
  if (r.cardH >= minH) return { cols: r.cols, cardH: r.cardH, rail: false, scroll: false, foot };
  const cols = Math.max(1, Math.floor((w + gap) / (minH * RATIO + gap)));
  return { cols, cardH: Math.min((w - gap * (cols - 1)) / cols / RATIO, minH * 1.3), rail: false, scroll: true, foot };
}
