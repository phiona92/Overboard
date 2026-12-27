import { ArrowLeft, Check, Crown, Expand, Flag, Group, Heart, History, LayoutGrid, Library, ListChecks, Minus, Moon, Palette, Plus, QrCode, Redo2, RotateCcw, Settings, Sparkles, Sun } from 'lucide-react';
import type { ReactNode } from 'react';
import { seenFrom } from '../domain/seats.ts';
import type { Place } from '../domain/seats.ts';
import * as T from '../domain/table.ts';
import { COLORS, COUNTERS, FEATURES } from '../domain/table.ts';
import type { Feature } from '../domain/table.ts';
import { MANAHOARD, cutOff, embedded, goBack } from '../embed.ts';
import { t } from '../i18n.ts';
import { cardName } from '../names.ts';
import { actTable, open, setProfile, setTable, usePrefs, useTable } from '../store.ts';
import { Modal } from './controls.tsx';
import { Plate, Tally } from './Edge.tsx';
import { FEATURE_ICON } from './features.ts';
import { Field } from './field.tsx';
import { Hold } from './hold.tsx';
import { colorOf, seatName, useGame, useRivals, useSeat, useSeatData, useShared } from './seat.tsx';
import type { Rival } from './seat.tsx';
import { untapAll } from './turns.ts';

const Back = () => { const seat = useSeat(); return <button className="icon" onClick={() => seat.open({ type: 'menu' })} aria-label={t('back')}><ArrowLeft /></button>; };

/* ---------- life and counters ---------- */

export function LifeDialog({ places }: { places: Place[] }) {
  const seat = useSeat(), s = useSeatData(), table = useTable((x) => x.table), rivals = useRivals();
  const { on } = table;
  const crown = (key: 'monarch' | 'initiative') => actTable(seat.i, t(key), (x) => ({ ...x, [key]: x[key] === seat.i ? null : seat.i }));
  // Whoever has dealt commander damage stays in the list after leaving the game.
  const dealers: Rival[] = table.seats.length > 1 ? table.seats.flatMap((o, j) => (j === seat.i ? [] : [{ id: j, name: seatName(table, j), color: colorOf(o) }])) : rivals;
  const others = COUNTERS.filter((f) => on[f]);
  return (
    <Modal wide title={seatName(table, seat.i)} action={on.mono && <div className="crowns">
      <button className="pill" aria-pressed={table.monarch === seat.i} onClick={() => crown('monarch')} title={t('monarch')}><Crown />{t('monarch')}</button>
      <button className="pill" aria-pressed={table.initiative === seat.i} onClick={() => crown('initiative')} title={t('initiative')}><Flag />{t('initiative')}</button>
    </div>}>
      <div className={on.life && on.cmd ? 'lives' : 'lives one'}>
        {on.life && <div className={s.life <= 10 ? 'life-big low' : 'life-big'} style={{ background: colorOf(s) }}>
          <b>{s.life}</b>
          <div>{[-5, -1, 1, 5].map((d) => <Hold key={d} onStep={() => seat.actSeat(t('life'), (x) => T.addLife(x, d), 'life')}>{d > 0 ? `+${d}` : `−${-d}`}</Hold>)}</div>
        </div>}
        {on.cmd && <Commander dealers={dealers} places={places} />}
      </div>
      {others.length > 0 && <div className="tracks">{others.map((f) => <Track key={f} f={f} />)}</div>}
      {on.cmd && <p className="note">{t('cmdHint')}</p>}
    </Modal>
  );
}

/** The others in the places where they sit, seen from here. */
function Commander({ dealers, places }: { dealers: Rival[]; places: Place[] }) {
  const seat = useSeat(), s = useSeatData();
  const at = new Map(dealers.map((d) => [d.id, places.length > 1 && places[d.id] ? seenFrom(places[seat.i], places[d.id]) : { x: 0, y: 0 }]));
  const xs = [...new Set([0, ...[...at.values()].map((p) => p.x)])].sort((a, b) => a - b), ys = [...new Set([0, ...[...at.values()].map((p) => p.y)])].sort((a, b) => a - b);
  const list = places.length <= 2 || xs.length > 2 || places[seat.i].w <= 520;
  const cell = (d: Rival) => {
    const n = s.cmd[d.id] ?? 0, add = (by: number) => seat.actSeat(t('hCmd', { name: d.name }), (x) => T.addCommander(x, d.id, by), `cmd${d.id}`);
    return (
      <div key={d.id} className={n >= 15 ? 'dealer bad' : 'dealer'} role="group" aria-label={t('cmdFrom', { name: d.name })}>
        <Plate name={d.name} color={d.color}>{n}</Plate>
        <Hold disabled={!n} onStep={() => add(-1)} aria-label={`${t('cmdFrom', { name: d.name })} −1`}><Minus /></Hold>
        <Hold onStep={() => add(1)} aria-label={`${t('cmdFrom', { name: d.name })} +1`}><Plus /></Hold>
      </div>
    );
  };
  return (
    <div className="dealers" style={{ gridTemplateColumns: list ? 'repeat(auto-fit, minmax(150px, 1fr))' : `repeat(${xs.length}, minmax(0, 1fr))` }}>
      <h3>{t('f_cmd')}</h3>
      {list ? dealers.map(cell) : ys.flatMap((y) => xs.map((x) => {
        const d = dealers.find((k) => at.get(k.id)!.x === x && at.get(k.id)!.y === y);
        return d ? cell(d) : <div key={`${x},${y}`} className={x === 0 && y === 0 ? 'dealer me' : ''}>{x === 0 && y === 0 && t('you')}</div>;
      }))}
    </div>
  );
}

function Track({ f }: { f: Feature }) {
  const seat = useSeat(), n = useSeatData().counters[f] ?? 0, Icon = FEATURE_ICON[f];
  const add = (by: number) => seat.actSeat(t(`f_${f}`), (s) => T.addCounter(s, f, by), f);
  const hint = f === 'tax' && n ? t('taxHint', { n: 2 * n }) : f === 'poison' ? t('poisonHint') : f === 'speed' ? t('speedHint') : f === 'storm' ? t('stormHint') : null;
  return (
    <div className={f === 'poison' && n >= 7 ? 'track bad' : 'track'} role="group" aria-label={t(`f_${f}`)}>
      <Icon /><span>{t(`f_${f}`)}{hint && <small>{hint}</small>}</span>
      <Hold disabled={!n} onStep={() => add(-1)} aria-label={`${t(`f_${f}`)} −1`}><Minus /></Hold><b>{n}</b><Hold onStep={() => add(1)} aria-label={`${t(`f_${f}`)} +1`}><Plus /></Hold>
    </div>
  );
}

/* ---------- menu ---------- */

export function MenuDialog() {
  const seat = useSeat(), s = useSeatData(), g = useGame(), shared = useShared();
  const table = useTable((x) => x.table), steps = useTable((x) => x.past[seat.i].length), next = useTable((x) => x.future[seat.i].length);
  const deck = usePrefs((p) => p.decks.find((d) => d.id === s.deck)?.name);
  const lit = [...new Set(g.effects.filter((e) => e.on).map((e) => cardName(e.name)))].join(', ');
  const item = (icon: ReactNode, name: string, note: string | undefined, onClick: () => void) => <button onClick={onClick}>{icon}<span>{name}{note && <small>{note}</small>}</span></button>;
  const go = (d: Parameters<typeof seat.open>[0]) => () => seat.open(d);
  const full = !!document.fullscreenElement || (document.fullscreenEnabled && !matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches);
  const any = Object.values(table.on).some(Boolean);
  return (
    <Modal fit title={shared || s.name ? seatName(table, seat.i) : t('menu')}>
      <div className="items">
        {shared && item(<RotateCcw />, t('untapAllMine'), undefined, () => { untapAll(seat); seat.close(); })}
        {item(<Sparkles />, t('effects'), lit || t('effectsHint'), go({ type: 'effects' }))}
        {item(<Group />, t('board'), t('boardHint'), go({ type: 'actions' }))}
        {item(<History />, t('history'), t('stepsN', { n: steps }), go({ type: 'history' }))}
        {next > 0 && item(<Redo2 />, t('redo'), undefined, () => seat.redo())}
        {any && item(<Heart />, t('myCounters'), undefined, go({ type: 'life' }))}
        {item(<Palette />, t('profile'), deck ?? t('noDeck'), go({ type: 'profile' }))}
        {item(<QrCode />, t('share'), undefined, go({ type: 'share' }))}
      </div>
      <Tally g={g} />
      {shared && <h3>{t('forAll')}</h3>}
      <div className="items">
        {item(<LayoutGrid />, t('newGame'), t('newGameHint'), () => { seat.close(); open(seat.i, { type: 'setup' }); })}
        {item(<ListChecks />, t('features'), t('featuresHint'), go({ type: 'features' }))}
        {table.on.day && item(table.day === 'night' ? <Moon /> : <Sun />, t(table.day === 'night' ? 'isNight' : table.day ? 'isDay' : 'startDay'), t('toggleHint'), () => setTable((x) => ({ ...x, day: x.day === 'day' ? 'night' : 'day' })))}
        {item(<Settings />, t('settings'), undefined, go({ type: 'settings' }))}
        {full && item(<Expand />, t('fullscreen'), undefined, () => { seat.close(); void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()); })}
        {embedded() ? item(<ArrowLeft />, t('backTo'), undefined, goBack) : cutOff() ? item(<Library />, t('toHoard'), undefined, () => seat.toast(t('toHoardApp')))
          : <a href={MANAHOARD}><Library /><span>{t('toHoard')}</span></a>}
      </div>
    </Modal>
  );
}

export function FeatureSwitches({ on, set }: { on: Partial<Record<Feature, boolean>>; set: (f: Feature, v: boolean) => void }) {
  return (
    <div className="switches">
      {FEATURES.map((f) => { const Icon = FEATURE_ICON[f]; return (
        <button key={f} className="toggle" role="switch" aria-checked={!!on[f]} onClick={() => set(f, !on[f])}><span><Icon />{t(`f_${f}`)}</span><i aria-hidden /></button>
      ); })}
    </div>
  );
}

export function FeaturesDialog() {
  const on = useTable((s) => s.table.on);
  return <Modal title={<><Back />{t('features')}</>}><FeatureSwitches on={on} set={(f, v) => setTable((x) => T.setFeature(x, f, v))} /></Modal>;
}

/* ---------- name, colour, deck ---------- */

export function ColorPicker({ value, taken, onChange }: { value: number; taken: number[]; onChange: (c: number) => void }) {
  return (
    <div className="colors" role="radiogroup" aria-label={t('playerColour')}>
      {COLORS.map((c, k) => (
        <button key={c} role="radio" aria-checked={value === k} aria-label={`${t(`c_${k}` as 'c_0')}${taken.includes(k) ? `, ${t('colourTaken')}` : ''}`} style={{ background: c }} onClick={() => onChange(k)}>
          {value === k ? <Check /> : taken.includes(k) && <i />}
        </button>
      ))}
    </div>
  );
}

export function DeckPicker({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const decks = usePrefs((s) => s.decks);
  return (
    <div className="wrap" role="radiogroup" aria-label={t('deckForTokens')}>
      <button role="radio" className="pill" aria-checked={!value} onClick={() => onChange(null)}>{t('noDeck')}</button>
      {decks.map((d) => <button key={d.id} role="radio" className="pill" aria-checked={value === d.id} onClick={() => onChange(d.id)}>{d.name}</button>)}
    </div>
  );
}

export function ProfileDialog() {
  const seat = useSeat(), s = useSeatData(), seats = useTable((x) => x.table.seats);
  // A colour somebody else has changes hands.
  const color = (c: number) => { const other = seats.findIndex((x, j) => j !== seat.i && x.color === c); if (other >= 0) setProfile(other, { color: s.color }); setProfile(seat.i, { color: c }); };
  return (
    <Modal title={<><Back />{t('profile')}</>}>
      <h3>{t('customName')}</h3>
      <Field value={s.name} onChange={(name) => setProfile(seat.i, { name })} label={t('customName')} placeholder={t('player', { n: seat.i + 1 })} />
      <h3>{t('playerColour')}</h3>
      <ColorPicker value={s.color} taken={seats.filter((_, j) => j !== seat.i).map((x) => x.color)} onChange={color} />
      <h3>{t('deckForTokens')}</h3>
      <DeckPicker value={s.deck} onChange={(deck) => setProfile(seat.i, { deck })} />
      <button className="plain spaced" onClick={() => seat.open({ type: 'add', tab: 'deck' })}><Library />{t('importDeck')}</button>
    </Modal>
  );
}
