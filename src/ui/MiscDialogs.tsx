import qrcode from 'qrcode-generator';
import { Copy, Download, Redo2, RefreshCw, RotateCw, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as B from '../domain/board.ts';
import { encodeBoard } from '../domain/share.ts';
import { faceOf } from '../domain/tokens.ts';
import { clearCacheAndReload, refreshLibrary, useLibrary } from '../data/library.ts';
import { locale, t } from '../i18n.ts';
import { faceName } from '../names.ts';
import { exportAll, importAll, usePrefs, useTable } from '../store.ts';
import type { Lang, Theme } from '../store.ts';
import { leave } from './actions.ts';
import { Modal, NumberPad, Row, Seg, Toggle } from './controls.tsx';
import { Field } from './field.tsx';
import { useGame, useSeat, useShared } from './seat.tsx';

const when = (d: number | string) => new Date(d).toLocaleString(locale(), { dateStyle: 'medium', timeStyle: 'short' });

export function CountDialog({ id }: { id: string }) {
  const seat = useSeat(), g = useGame();
  const s = g.stacks.find((x) => x.id === id);
  if (!s) return null;
  const name = faceName(faceOf(g, s));
  const set = (n: number) => { seat.act(t('hCount', { name, n }), (h) => B.mutate(h, id, 'all', () => ({ count: n })).game); seat.close(); };
  return (
    <Modal title={`${name}: ${t('setCount')}`}>
      <NumberPad start={s.count}>{(n) => n < s.count
        ? <><button className="danger" onClick={() => { leave(seat, s, s.count - n, 'die'); seat.close(); }}>{t('theyDied')}: {s.count - n}</button><button className="plain" onClick={() => { leave(seat, s, s.count - n, 'gone'); seat.close(); }}>{t('justRemove')}</button></>
        : <button className="primary" disabled={n === s.count} onClick={() => set(n)}>{t('set')}</button>}
      </NumberPad>
      <p className="note">{t('setCountHint')}</p>
    </Modal>
  );
}

export function ScopeDialog({ id }: { id: string }) {
  const seat = useSeat(), s = useGame().stacks.find((y) => y.id === id);
  if (!s) return null;
  return (
    <Modal title={t('scopeTitle')}>
      <NumberPad start={Math.min(2, s.count)} max={s.count}>{(n) => <>
        <button className="primary" disabled={n < 1} onClick={() => { seat.setScope(id, n); seat.close(); }}>{t('of', { n, m: s.count })}</button>
        <button className="plain" onClick={() => { seat.setScope(id, 'all'); seat.close(); }}>{t('all')}</button>
      </>}</NumberPad>
    </Modal>
  );
}

export function HistoryDialog() {
  const seat = useSeat(), past = useTable((s) => s.past[seat.i]), next = useTable((s) => s.future[seat.i].length);
  return (
    <Modal title={t('history')} action={next > 0 && <button className="plain" onClick={() => seat.redo()}><Redo2 />{t('redo')}</button>}>
      <p className="note">{t(past.length ? 'historyHint' : 'historyEmpty')}</p>
      <ol className="log">
        {past.map((e, i) => ({ e, steps: past.length - i })).reverse().map(({ e, steps }) => (
          <li key={`${e.at}-${steps}`}><button onClick={() => { seat.undo(steps); seat.close(); }}><span>{e.label}</span><time>{new Date(e.at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })}</time></button></li>
        ))}
      </ol>
    </Modal>
  );
}

export function ShareDialog() {
  const seat = useSeat(), g = useGame();
  const [url, setUrl] = useState('');
  useEffect(() => { void encodeBoard(g).then((c) => setUrl(`${location.href.split('#')[0]}#v=${c}`)); }, [g]);
  const svg = useMemo(() => {
    if (!url) return null;
    try {
      const q = qrcode(0, 'L');
      q.addData(url);
      q.make();
      return q.createSvgTag({ cellSize: 4, margin: 12, scalable: true });
    } catch { return ''; }
  }, [url]);
  const copy = () => navigator.clipboard.writeText(url).then(() => seat.toast(t('copied')), () => undefined);
  const local = /^(localhost|127\.|\[::1)/.test(location.hostname);
  return (
    <Modal title={t('share')}>
      <p className="note">{t('shareText')}</p>
      {local && <p className="note warn">{t('shareLocal')}</p>}
      {svg ? <div className="qr" dangerouslySetInnerHTML={{ __html: svg }} /> : svg === '' && <p className="note warn">{t('shareBig')}</p>}
      <button className="plain" onClick={copy}><Copy />{t('copyLink')}</button>
    </Modal>
  );
}

/** What the browser reports right now; the first thing to look at when the board does not fit the screen. */
function Viewport() {
  const read = () => {
    const board = document.querySelector('.grid-wrap');
    const page = document.documentElement;
    const app = document.querySelector('.app');
    return t('viewport', {
      pw: page.clientWidth, ph: page.clientHeight, sw: screen.width, sh: screen.height, o: screen.orientation?.type ?? '',
      fix: page.classList.contains('stale-viewport') ? ` → ${app?.clientWidth} × ${app?.clientHeight}` : '',
      w: innerWidth, h: innerHeight, bw: board?.clientWidth ?? 0, bh: board?.clientHeight ?? 0, z: (visualViewport?.scale ?? 1).toFixed(2),
    });
  };
  const [text, setText] = useState(read);
  useEffect(() => {
    const id = setInterval(() => setText(read()), 500);
    return () => clearInterval(id);
  }, []);
  return <>{text}</>;
}

export function SettingsDialog() {
  const seat = useSeat(), shared = useShared(), p = usePrefs();
  const lib = useLibrary();
  const file = useRef<HTMLInputElement>(null);
  const [clearing, setClearing] = useState(false);
  const clear = async () => {
    setClearing(true);
    if (await clearCacheAndReload()) return;
    setClearing(false);
    seat.toast(t('clearOffline'));
    seat.close();
  };
  const save = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([exportAll()], { type: 'application/json' }));
    a.download = `overboard-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <Modal title={t('settings')}>
      <Row label={t('theme')}><Seg<Theme> label={t('theme')} value={p.theme} options={[['system', t('system')], ['light', t('light')], ['dark', t('dark')], ['oled', t('oled')]]} onChange={(theme) => usePrefs.setState({ theme })} /></Row>
      <Row label={t('language')}><Seg<Lang> label={t('language')} value={p.lang} options={[['system', t('system')], ['de', 'Deutsch'], ['en', 'English']]} onChange={(lang) => usePrefs.setState({ lang })} /></Row>
      <Row label={t('awake')}><Toggle on={p.awake} onChange={(awake) => usePrefs.setState({ awake })}>{null}</Toggle></Row>
      {!shared && <Row label={t('opponents')}>
        <div className="names">{[0, 1, 2].map((i) => <Field key={i} value={p.opponents[i] ?? ''} placeholder={t('opponent', { n: i + 1 })} label={t('opponent', { n: i + 1 })}
          onChange={(name) => usePrefs.setState({ opponents: [0, 1, 2].map((j) => (j === i ? name : p.opponents[j] ?? '')) })} />)}</div>
      </Row>}
      <Row label={t('tokenData')} hint={lib.updated ? t('tokenCount', { n: lib.tokens.length, d: when(lib.updated) }) : t('builtIn', { n: lib.tokens.length })}>
        <button className="plain" disabled={!!lib.loading} onClick={() => void refreshLibrary()}><RefreshCw />{lib.loading ? t('refreshing', { n: lib.loading.done, m: lib.loading.total || '…' }) : t('refresh')}</button>
        {lib.failed && <small className="warn">{t('refreshFail')}</small>}
      </Row>
      <Row label={t('backup')}>
        <button className="plain" onClick={save}><Download />{t('export')}</button>
        <button className="plain" onClick={() => file.current?.click()}><Upload />{t('import')}</button>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          try { importAll(await f.text()); seat.close(); } catch { seat.toast(t('importBad')); }
        }} />
      </Row>
      <Row label={t('app')} hint={<>{t('version', { d: when(__BUILT__) })}<br /><Viewport /></>}>
        <button className="plain" disabled={clearing} onClick={() => void clear()}><RotateCw />{t(clearing ? 'clearing' : 'clearCache')}</button>
        <small className="under">{t('clearHint')}</small>
      </Row>
      <details className="legal"><summary>{t('privacy')}</summary>{t('privacyText')}</details>
      <p className="legal">{t('legal')} <a href="licenses.txt" target="_blank" rel="noreferrer">{t('licenses')}</a></p>
    </Modal>
  );
}
