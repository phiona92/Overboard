import { X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { maxPlayers, placeStyle, seatPlaces, shapeOn, shapesFor } from '../domain/seats.ts';
import type { Shape } from '../domain/seats.ts';
import { newSeat, setFeature } from '../domain/table.ts';
import type { Seat } from '../domain/table.ts';
import { t } from '../i18n.ts';
import type { Key } from '../i18n.ts';
import { close, startTable, toast, usePrefs, useTable } from '../store.ts';
import { Seg, Toggle } from './controls.tsx';
import { ColorPicker, DeckPicker, FeatureSwitches } from './PlayerDialogs.tsx';
import { colorOf } from './seat.tsx';

type Who = Pick<Seat, 'name' | 'color' | 'deck'>;
const SHAPES: Record<Shape, Key> = { pair: 'shapePair', cross: 'shapeCross', same: 'shapeSame', side: 'shapeSide' };

/** Everybody looks at this one together, so it covers the whole table and faces the bottom. */
export function SetupScreen({ by, size }: { by: number; size: { w: number; h: number } }) {
  const { table } = useTable.getState();
  const decks = usePrefs((s) => s.decks);
  const [n, setN] = useState(table.seats.length);
  const [shape, setShape] = useState(table.shape);
  const [on, setOn] = useState(table.on);
  const [start, setStart] = useState(table.start);
  // All four are kept, so that going from four to two and back loses nothing.
  const [who, setWho] = useState<Who[]>(() => {
    const now: Who[] = table.seats.map(({ name, color, deck }) => ({ name, color, deck }));
    for (let i = now.length; i < 4; i++) { const s = newSeat(i), free = [0, 1, 2, 3, 4, 5, 6, 7].filter((c) => !now.some((x) => x.color === c)); now.push({ name: '', color: free.includes(s.color) ? s.color : free[0], deck: null }); }
    return now;
  });
  const [edit, setEdit] = useState<number | null>(null);
  const played = table.seats.some((s) => s.game.stacks.length > 0);
  const [keepBoards, setKeepBoards] = useState(false);
  const [keepFx, setKeepFx] = useState(true);
  const hasFx = table.seats.some((s) => s.game.effects.length > 0);
  const box = useRef<HTMLElement>(null);
  const done = () => close(by);
  useEffect(() => box.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (edit !== null) setEdit(null); else done(); } };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });

  const max = maxPlayers(size.w, size.h);
  const w = Math.min(480, size.w - 32), h = Math.round(w * Math.min(0.74, Math.max(0.62, size.h / size.w)));
  const shapes = shapesFor(n, size.w, size.h), used = shapeOn(n, shape, size.w, size.h);
  const patch = (i: number, p: Partial<Who>) => setWho((l) => l.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const color = (i: number, c: number) => setWho((l) => l.map((x, j) => (j === i ? { ...x, color: c } : x.color === c ? { ...x, color: l[i].color } : x)));
  const go = (draw: boolean) => {
    const first = draw ? Math.floor(Math.random() * n) : 0;
    startTable({ seats: who.slice(0, n).map((x) => ({ ...x, name: x.name.trim() })), shape: shapesFor(n).includes(shape) ? shape : used, on, start }, { fresh: !keepBoards, keepEffects: keepFx, first }, t(keepBoards ? 'hSeats' : 'newGame'));
    if (draw) toast(first, t('youStart'));
  };

  return (
    <section ref={box} tabIndex={-1} className="setup-screen" role="dialog" aria-modal="true" aria-label={t('newGame')}>
      <header className="modal-head"><h2>{t('newGame')}</h2><button className="icon" onClick={done} aria-label={t('close')}><X /></button></header>
      <div className="setup-body"><div className="setup-cols">
        <div>
          <h3>{t('playersHere')}</h3>
          <div className="seg" role="radiogroup" aria-label={t('playersHere')}>{[1, 2, 3, 4].map((k) => <button key={k} role="radio" aria-checked={n === k} disabled={k > max} onClick={() => { setN(k); setEdit(null); }}>{k}</button>)}</div>
          {max < 4 && <p className="note">{t('tooSmall')}</p>}
          {n > 1 && shapes.length > 1 && <>
            <h3>{t('places')}</h3>
            <div className="shapes" role="radiogroup" aria-label={t('places')}>
              {shapes.map((v) => (
                <button key={v} role="radio" aria-checked={used === v} onClick={() => setShape(v)}>
                  <span className="shape">{seatPlaces(n, v, 78, 54, 2).map((p, i) => <u key={i} style={placeStyle(p)} />)}</span>{t(v === 'pair' && n === 3 ? 'shapeThree' : v === 'pair' && n === 2 ? 'shapeTwo' : SHAPES[v])}
                </button>
              ))}
            </div>
          </>}
          <h3>{t('whoWhere')}<small>{t('whoWhereHint')}</small></h3>
          <div className="plan" style={{ width: w, height: h }}>
            {seatPlaces(n, used, w, h, 3).map((p, i) => (
              <button key={i} className="plan-seat" style={placeStyle(p)} onClick={() => setEdit(i)} aria-label={t('seatSetup', { name: who[i].name || t('player', { n: i + 1 }) })}>
                <small>{decks.find((d) => d.id === who[i].deck)?.name ?? t('noDeck')}</small>
                <span style={{ background: colorOf(who[i]) }}>{who[i].name || t('player', { n: i + 1 })}</span>
              </button>
            ))}
          </div>
        </div>
        <div>
          <h3>{t('features')}</h3>
          <FeatureSwitches on={on} set={(f, v) => setOn(setFeature({ ...table, on }, f, v).on)} />
          <p className="note">{t('featuresLater')}</p>
          {on.life && !keepBoards && <>
            <h3>{t('startLife')}</h3>
            <div className="inline">
              <Seg label={t('startLife')} value={start} options={[20, 25, 30, 40].map((x) => [x, x])} onChange={setStart} />
              <input className="text short" inputMode="numeric" aria-label={t('startLife')} value={start || ''} onChange={(e) => setStart(Math.min(9999, parseInt(e.target.value, 10) || 0))} />
            </div>
          </>}
          {played && <div className="stack"><Toggle on={keepBoards} onChange={setKeepBoards}><span>{t('keepBoards')}<small>{t('keepBoardsHint')}</small></span></Toggle></div>}
          {hasFx && !keepBoards && <div className="stack"><Toggle on={keepFx} onChange={setKeepFx}>{t('keepFx')}</Toggle></div>}
          {played && !keepBoards && <p className="note">{t('newGameText')}</p>}
        </div>
      </div></div>
      <footer className="modal-foot">
        {n > 1 && !keepBoards && <button className="plain" onClick={() => go(true)}>{t('drawFirst')}</button>}
        <button className="primary big" onClick={() => go(false)}>{t(keepBoards ? 'applySeats' : 'startGame')}</button>
      </footer>
      {edit !== null && (
        <div className="veil" onClick={(e) => { if (e.target === e.currentTarget) setEdit(null); }}>
          <div className="modal" role="dialog" aria-modal="true" aria-label={t('seatSetup', { name: who[edit].name || t('player', { n: edit + 1 }) })}>
            <header className="modal-head"><h2>{who[edit].name || t('player', { n: edit + 1 })}</h2><button className="icon" onClick={() => setEdit(null)} aria-label={t('close')}><X /></button></header>
            <div className="modal-body">
              <h3>{t('customName')}</h3>
              <input className="text" value={who[edit].name} placeholder={t('player', { n: edit + 1 })} aria-label={t('customName')} onChange={(e) => patch(edit, { name: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') setEdit(null); }} />
              <h3>{t('playerColour')}</h3>
              <ColorPicker value={who[edit].color} taken={who.slice(0, n).filter((_, j) => j !== edit).map((x) => x.color)} onChange={(c) => color(edit, c)} />
              <h3>{t('deckForTokens')}</h3>
              <DeckPicker value={who[edit].deck} onChange={(deck) => patch(edit, { deck })} />
              {!decks.length && <p className="note">{t('decksLater')}</p>}
            </div>
            <footer className="modal-foot"><button className="primary" onClick={() => setEdit(null)}>{t('done')}</button></footer>
          </div>
        </div>
      )}
    </section>
  );
}
