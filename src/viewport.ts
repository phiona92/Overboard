/**
 * Chrome on the iPad keeps laying the page out for the old orientation after a turn, until the app is
 * left and reopened: in portrait it still reports a page of 1373 × 816. The styles only depend on the
 * size of .app, so it is enough to notice this and give .app the size the screen really has.
 */
export interface Reported { layoutW: number; layoutH: number; innerW: number; screenA: number; screenB: number; portrait: boolean | null }

/** The true page size if the reported one belongs to the other orientation, otherwise null. */
export function staleSize(r: Reported): { w: number; h: number } | null {
  const long = Math.max(r.screenA, r.screenB);
  const short = Math.min(r.screenA, r.screenB);
  const near = (a: number, b: number) => Math.abs(a - b) < 3;
  if (long - short < 40) return null;
  // The window width is already right when the page width is not, so it counts as evidence too.
  const portrait = near(r.innerW, short) && near(r.layoutW, long) ? true : near(r.innerW, long) && near(r.layoutW, short) ? false : r.portrait;
  if (portrait === null || !near(r.layoutW, portrait ? long : short)) return null;
  // Tabs and address bar take the same height either way. Anything else is a smaller window, not a stale page.
  const bars = (portrait ? short : long) - r.layoutH;
  if (bars < -2 || bars > 260) return null;
  return { w: portrait ? short : long, h: (portrait ? long : short) - Math.max(0, bars) };
}

/**
 * Installed on an iPhone, the page sometimes ends above the home indicator and still reports the inset
 * for it. The distance would then be kept twice. What is missing from the screen is normally the status
 * bar alone, less than 30 px more than the inset; with a band below it is the inset more.
 */
export function endsAbove(r: { innerW: number; innerH: number; screenA: number; screenB: number; inset: number }): boolean {
  if (!r.inset || r.innerH < r.innerW || Math.max(r.screenA, r.screenB) > 1000) return false;
  return Math.max(r.screenA, r.screenB) - r.innerH - r.inset >= 44;
}

function isPortrait(): boolean | null {
  const type = screen.orientation?.type;
  if (type) return type.startsWith('portrait');
  const angle = (window as { orientation?: number }).orientation;
  return typeof angle === 'number' ? angle % 180 === 0 : null;
}

export function watchViewport() {
  const root = document.documentElement;
  const ios = navigator.maxTouchPoints > 1 && /iPad|iPhone|Macintosh/.test(navigator.userAgent);
  if (!ios) return;
  const check = () => {
    const fix = staleSize({
      layoutW: root.clientWidth, layoutH: root.clientHeight, innerW: window.innerWidth,
      screenA: screen.width, screenB: screen.height, portrait: isPortrait(),
    });
    root.classList.toggle('stale-viewport', !!fix);
    root.classList.toggle('clear-below', endsAbove({
      innerW: window.innerWidth, innerH: window.innerHeight, screenA: screen.width, screenB: screen.height,
      inset: parseFloat(getComputedStyle(root).getPropertyValue('--inset-below')) || 0,
    }));
    if (fix) {
      root.style.setProperty('--app-w', `${fix.w}px`);
      root.style.setProperty('--app-h', `${fix.h}px`);
      if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
    } else {
      root.style.removeProperty('--app-w');
      root.style.removeProperty('--app-h');
    }
  };
  check();
  for (const name of ['resize', 'orientationchange', 'pageshow', 'focus']) window.addEventListener(name, check);
  document.addEventListener('visibilitychange', check);
  window.visualViewport?.addEventListener('resize', check);
  // Neither the turn nor the late correction is announced reliably.
  setInterval(check, 500);
}
