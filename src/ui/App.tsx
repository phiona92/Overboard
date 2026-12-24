import { useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { fitGrid } from '../domain/layout.ts';
import type { TileView } from '../domain/share.ts';
import { decodeBoard } from '../domain/share.ts';
import { loadLibrary, useLibrary } from '../data/library.ts';
import { locale, t } from '../i18n.ts';
import { deckCodeIn, decodeDeck } from '../domain/handoff.ts';
import { open, redo, toast, undo, usePrefs, useUi } from '../store.ts';
import { ActionsDialog } from './ActionsDialog.tsx';
import { AddDialog } from './AddDialog.tsx';
import { Board, Strip } from './Board.tsx';
import { useSize } from './controls.tsx';
import { DetailDialog } from './DetailDialog.tsx';
import { EffectsDialog } from './EffectsDialog.tsx';
import { CountDialog, HistoryDialog, ScopeDialog, SettingsDialog, ShareDialog } from './MiscDialogs.tsx';
import { Tile } from './Tile.tsx';
import { CombatBar, Toolbar } from './Toolbar.tsx';

function useTheme() {
  const theme = usePrefs((s) => s.theme);
  useEffect(() => {
    const m = matchMedia('(prefers-color-scheme: dark)');
    const set = () => {
      const oled = theme === 'oled';
      const dark = oled || theme === 'dark' || (theme === 'system' && m.matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
      document.documentElement.toggleAttribute('data-oled', oled);
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', oled ? '#000000' : dark ? '#1e2227' : '#ffffff');
    };
    set();
    m.addEventListener('change', set);
    return () => m.removeEventListener('change', set);
  }, [theme]);
}

function useWakeLock() {
  const awake = usePrefs((s) => s.awake);
  useEffect(() => {
    if (!awake || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let live = true;
    // Browsers drop the lock whenever the tab is hidden, so it is taken again on return.
    const take = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock.request('screen').then((l) => { if (live) lock = l; else void l.release(); }, () => undefined);
    };
    take();
    document.addEventListener('visibilitychange', take);
    return () => { live = false; document.removeEventListener('visibilitychange', take); void lock?.release(); };
  }, [awake]);
}

/** iPadOS lays its own close button over the top left corner; a page can only make room for it. */
function useFullscreenInset() {
  useEffect(() => {
    const ipad = navigator.maxTouchPoints > 1 && /iPad|Macintosh/.test(navigator.userAgent);
    const set = () => document.documentElement.classList.toggle('ios-fullscreen', ipad && !!document.fullscreenElement);
    set();
    document.addEventListener('fullscreenchange', set);
    return () => document.removeEventListener('fullscreenchange', set);
  }, []);
}

export function App() {
  useTheme();
  useFullscreenInset();
  const lang = usePrefs((s) => s.lang);
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  useEffect(() => { document.documentElement.lang = locale(); }, [lang]);
  return hash.startsWith('#v=') ? <Shared key={hash} code={hash.slice(3)} /> : <Table key={lang} />;
}

/** A deck sent from Manahoard sits in the link. It is taken out, so that reloading does not bring it in again. */
function receiveDeck() {
  const code = deckCodeIn(location.hash);
  if (!code) return;
  history.replaceState(null, '', location.pathname + location.search);
  decodeDeck(code).then((handoff) => open({ type: 'add', tab: 'deck', handoff }), () => toast(t('deckLinkBad')));
}

function Table() {
  useWakeLock();
  const { dialog: d, toast: note } = useUi();
  const loading = useLibrary((s) => s.loading);
  const { needRefresh: [fresh], updateServiceWorker } = useRegisterSW();
  useEffect(() => {
    // Tokens are looked up in the library, so it has to be there first.
    void loadLibrary().then(receiveDeck);
    addEventListener('hashchange', receiveDeck);
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || /INPUT|TEXTAREA/.test((e.target as HTMLElement).tagName)) return;
      e.preventDefault();
      if (e.shiftKey) redo(); else undo();
    };
    addEventListener('keydown', key);
    return () => { removeEventListener('keydown', key); removeEventListener('hashchange', receiveDeck); };
  }, []);
  return (
    <div className="app">
      <Toolbar />
      <main>
        <Board />
        <div className="toasts" role="status">
          {note && <p key={note.id}>{note.text}</p>}
          {loading && loading.total > 0 && <p>{t('refreshing', { n: loading.done, m: loading.total })}</p>}
          {fresh && <p>{t('update')}<button onClick={() => void updateServiceWorker(true)}>{t('reload')}</button></p>}
        </div>
      </main>
      <CombatBar />
      <Strip />
      {d?.type === 'add' && <AddDialog key={d.handoff && JSON.stringify(d.handoff)} tab={d.tab} handoff={d.handoff} />}
      {d?.type === 'detail' && <DetailDialog key={d.id} id={d.id} n={d.n} />}
      {d?.type === 'count' && <CountDialog id={d.id} />}
      {d?.type === 'scope' && <ScopeDialog id={d.id} />}
      {d?.type === 'effects' && <EffectsDialog />}
      {d?.type === 'actions' && <ActionsDialog />}
      {d?.type === 'settings' && <SettingsDialog />}
      {d?.type === 'history' && <HistoryDialog />}
      {d?.type === 'share' && <ShareDialog />}
    </div>
  );
}

/** What opponents see after scanning the code: the same tiles without any controls. */
function Shared({ code }: { code: string }) {
  const [ref, size] = useSize<HTMLDivElement>();
  const [data, setData] = useState<{ at: number; tiles: TileView[] } | null>(null);
  useEffect(() => { decodeBoard(code).then(setData, () => location.replace('#')); }, [code]);
  const tiles = data?.tiles ?? [];
  const grid = fitGrid(tiles.length, size.w, size.h, { allowRail: false, notes: tiles.some((v) => v.origin) });
  return (
    <div className="app">
      <header className="bar"><p className="shared-title">{data && t('shareView', { d: new Date(data.at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }) })}</p></header>
      <main>
        <div ref={ref} className={grid.scroll ? 'grid-wrap scrolls' : 'grid-wrap'}>
          <div className="grid" style={{ gridTemplateColumns: `repeat(${grid.cols}, auto)` }}>
            {tiles.map((v, i) => <Tile key={i} v={v} height={grid.cardH} foot={grid.foot} />)}
          </div>
        </div>
      </main>
    </div>
  );
}
