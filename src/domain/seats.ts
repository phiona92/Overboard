/** How the seats lie around one screen. "pair": two sides facing each other; "cross": one per edge; "same": nobody turned; "side": two next to each other. */
export type Shape = 'pair' | 'cross' | 'same' | 'side';
/** A seat measures w × h from its player's point of view; r turns it, x and y are the top left corner of the area it covers. */
export interface Place { x: number; y: number; w: number; h: number; r: 0 | 90 | 180 | 270 }

/** Two players need enough height to face each other, or enough width to sit side by side; a phone only has one of the two. */
export function shapesFor(n: number, W = Infinity, H = Infinity): Shape[] {
  if (n === 1) return ['pair'];
  if (n > 2) return ['pair', 'cross', 'same'];
  const fits: Shape[] = [];
  if (H >= 560) fits.push('pair');
  if (W >= 700) fits.push('side');
  return fits.length ? fits : [W > H ? 'side' : 'pair'];
}
/** The chosen shape, or one that fits after the screen has been turned. */
export const shapeOn = (n: number, shape: Shape, W: number, H: number): Shape => { const l = shapesFor(n, W, H); return l.includes(shape) ? shape : l[0]; };
/** Below this, a seat has no room for cards and buttons. */
export const maxPlayers = (w: number, h: number) => (Math.min(w, h) < 560 ? 2 : 4);

/** Turn order runs clockwise, starting at the bottom left. */
export function seatPlaces(n: number, shape: Shape, W: number, H: number, gap = 2): Place[] {
  const hw = (W - gap) / 2, hh = (H - gap) / 2;
  if (n <= 1) return [{ x: 0, y: 0, w: W, h: H, r: 0 }];
  if (n === 2) {
    return shape === 'side'
      ? [{ x: 0, y: 0, w: hw, h: H, r: 0 }, { x: hw + gap, y: 0, w: hw, h: H, r: 0 }]
      : [{ x: 0, y: hh + gap, w: W, h: hh, r: 0 }, { x: 0, y: 0, w: W, h: hh, r: 180 }];
  }
  if (shape === 'cross') {
    const c = Math.round(Math.min(W * 0.27, H * 0.36)), m = W - 2 * (c + gap);
    const left: Place = { x: 0, y: 0, w: H, h: c, r: 90 }, right: Place = { x: W - c, y: 0, w: H, h: c, r: 270 };
    return n === 3
      ? [{ x: c + gap, y: 0, w: m, h: H, r: 0 }, left, right]
      : [{ x: c + gap, y: hh + gap, w: m, h: hh, r: 0 }, left, { x: c + gap, y: 0, w: m, h: hh, r: 180 }, right];
  }
  const far = shape === 'same' ? 0 : 180;
  return n === 3
    ? [{ x: 0, y: hh + gap, w: hw, h: hh, r: 0 }, { x: 0, y: 0, w: W, h: hh, r: far }, { x: hw + gap, y: hh + gap, w: hw, h: hh, r: 0 }]
    : [{ x: 0, y: hh + gap, w: hw, h: hh, r: 0 }, { x: 0, y: 0, w: hw, h: hh, r: far }, { x: hw + gap, y: 0, w: hw, h: hh, r: far }, { x: hw + gap, y: hh + gap, w: hw, h: hh, r: 0 }];
}

/** The area on the screen, as opposed to the size its player sees. */
export const areaOf = (p: Place) => (p.r === 90 || p.r === 270 ? { x: p.x, y: p.y, w: p.h, h: p.w } : { x: p.x, y: p.y, w: p.w, h: p.h });

/** Goes with "transform-origin: 0 0" at the top left of the table. */
export function placeStyle(p: Place): { width: number; height: number; transform: string } {
  const a = areaOf(p);
  const tx = p.x + (p.r === 90 || p.r === 180 ? a.w : 0), ty = p.y + (p.r === 180 || p.r === 270 ? a.h : 0);
  return { width: p.w, height: p.h, transform: `translate(${tx}px, ${ty}px) rotate(${p.r}deg)` };
}

/** Where another seat lies as seen from this one: negative x is to the left, negative y is across. */
export function seenFrom(me: Place, other: Place): { x: number; y: number } {
  const a = areaOf(me), b = areaOf(other), turn = (-me.r * Math.PI) / 180;
  const dx = b.x + b.w / 2 - a.x - a.w / 2, dy = b.y + b.h / 2 - a.y - a.h / 2;
  return { x: Math.round((dx * Math.cos(turn) - dy * Math.sin(turn)) / 40), y: Math.round((dx * Math.sin(turn) + dy * Math.cos(turn)) / 40) };
}

/** The turn button in the middle: its place, and the angle from there to the active seat (0 is down). */
export function hubPlace(n: number, shape: Shape, places: Place[], active: number, W: number, H: number): { x: number; y: number; angle: number } {
  let x = W / 2, y = H / 2;
  if (n === 2) { if (shape === 'side') y = 64; else x = W - 64; }
  if (n === 3 && shape === 'cross') y = 58;
  const s = places[active], a = areaOf(s);
  let angle: number = s.r;
  if (n === 2) angle = shape === 'side' ? (active ? -90 : 90) : active ? 180 : 0;
  else if (shape !== 'cross') {
    if (n === 3) angle = a.y < 10 ? 180 : a.x < 10 ? 45 : -45;
    else angle = Math.round(((Math.atan2(-(a.x + a.w / 2 - x), a.y + a.h / 2 - y) * 180) / Math.PI - 45) / 90) * 90 + 45;
  }
  return { x, y, angle };
}

/** Half the size of the turn button, with some air around it. */
const HUB = 53;
export interface HubGap { side: 'left' | 'right' | null; w: number; h: number; bottom: boolean; /** Room next to the button costs the cards less than room below it. */ beside: boolean }
/** The part of a seat that the turn button covers, as its player sees it. */
export function hubGap(p: Place, hub: { x: number; y: number }): HubGap | null {
  const a = areaOf(p), dx = hub.x - a.x, dy = hub.y - a.y;
  const [x, y] = p.r === 0 ? [dx, dy] : p.r === 90 ? [dy, a.w - dx] : p.r === 180 ? [a.w - dx, a.h - dy] : [a.h - dy, dx];
  if (x + HUB <= 0 || y + HUB <= 0 || x - HUB >= p.w || y - HUB >= p.h) return null;
  const side = x < p.w * 0.4 ? 'left' : x > p.w * 0.6 ? 'right' : null, bottom = y > p.h / 2;
  const w = side === 'left' ? x + HUB : side === 'right' ? p.w - x + HUB : 2 * HUB, h = bottom ? p.h - y + HUB : y + HUB;
  // Judged by the whole seat: the room left for cards depends on the answer, so it cannot decide it.
  return { side, w, h, bottom, beside: !!side && !bottom && w * (p.h - 80) < h * p.w };
}
