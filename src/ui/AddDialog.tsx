import { ArrowLeft, Search, Star, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import * as B from '../domain/board.ts';
import type { CreateRequest } from '../domain/board.ts';
import { parseDeck } from '../domain/deck.ts';
import { faceKey, selfScaling } from '../domain/tokens.ts';
import type { CopyChange, Leave, Print, TokenDef } from '../domain/types.ts';
import { PLUS } from '../domain/types.ts';
import { copyVariant } from '../data/convert.ts';
import { effectsOf, findToken, full, searchSources, searchTokens, slim, sourceTokens, useLibrary } from '../data/library.ts';
import { allPrints, englishName, searchCards, tokensOfCard, tokensOfCards } from '../data/scryfall.ts';
import { t } from '../i18n.ts';
import { act, close, remember, toast, toggleFavourite, useGame, usePrefs } from '../store.ts';
import type { Dialog } from '../store.ts';
import { FaceArt, Origin, Pips } from './Card.tsx';
import { Modal, Row, Seg, Stepper, Toggle, useDebounced } from './controls.tsx';
import { CounterEditor } from './Counters.tsx';

type Tab = NonNullable<Extract<Dialog, { type: 'add' }>['tab']>;

export function AddDialog({ tab: first = 'token' }: { tab?: Tab }) {
  const [tab, setTab] = useState<Tab>(first);
  const [q, setQ] = useState('');
  const [pick, setPick] = useState<TokenDef | null>(null);
  const choose = (d: TokenDef) => setPick(d.kind === 'card' || d.kind === 'custom' ? d : full(d));
  const tabs: [Tab, string][] = [['token', t('tabToken')], ['source', t('tabSource')], ['card', t('tabCard')], ['deck', t('tabDeck')], ['custom', t('tabCustom')]];
  if (pick) return <Setup key={pick.key} base={pick} back={() => setPick(null)} />;
  return (
    <Modal wide title={t('addToken')}>
      <Seg label={t('addToken')} value={tab} options={tabs} onChange={setTab} />
      {tab !== 'deck' && tab !== 'custom' && (
        <label className="search">
          <Search aria-hidden />
          <input type="search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} autoCorrect="off" spellCheck={false}
            placeholder={t(tab === 'token' ? 'searchToken' : tab === 'source' ? 'searchSource' : 'searchCard')} aria-label={t(tab === 'token' ? 'searchToken' : tab === 'source' ? 'searchSource' : 'searchCard')} />
        </label>
      )}
      {tab === 'token' && <TokenTab q={q} choose={choose} />}
      {tab === 'source' && <SourceTab q={q} choose={choose} />}
      {tab === 'card' && <CardTab q={q} choose={choose} />}
      {tab === 'deck' && <DeckTab choose={choose} />}
      {tab === 'custom' && <CustomTab choose={choose} />}
    </Modal>
  );
}

export function Hits({ list, choose, title, from }: { list: TokenDef[]; choose: (d: TokenDef) => void; title?: ReactNode; from?: (d: TokenDef) => string }) {
  const fav = usePrefs((s) => s.favourites);
  if (!list.length) return null;
  return (
    <section>
      {title && <h3>{title}</h3>}
      <ul className="hits">
        {list.map((d) => {
          const f = d.faces[0];
          const on = fav.some((x) => x.key === d.key);
          return (
            <li key={d.key}>
              <button className="hit" onClick={() => choose(d)}>
                <FaceArt face={f} print={d.prints[0]} size="grid" lazy />
                <span className="hit-text">
                  <strong>{d.faces.map((x) => x.name).join(' // ')}</strong>
                  <span className="hit-meta">{f.p !== null && <b>{f.p}/{f.t}</b>}<Pips colors={f.colors} />{f.type}</span>
                  <small>{from ? from(d) : f.text.replace(/\([^)]*\)/g, '').trim()}</small>
                </span>
              </button>
              <button className="star" aria-pressed={on} aria-label={`${t('favourites')}: ${f.name}`} onClick={() => toggleFavourite(slim(d))}><Star /></button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function TokenTab({ q, choose }: { q: string; choose: (d: TokenDef) => void }) {
  const tokens = useLibrary((s) => s.tokens);
  const { favourites, recent, decks, activeDeck } = usePrefs();
  const deck = decks.find((d) => d.id === activeDeck);
  const hits = useMemo(() => searchTokens(tokens, q), [tokens, q]);
  const common = useMemo(() => [...tokens].filter((d) => d.kind === 'token').sort((a, b) => b.prints.length - a.prints.length).slice(0, 18), [tokens]);
  if (q.trim()) return hits.length ? <Hits list={hits} choose={choose} /> : <p className="note">{t('noHits', { q })}</p>;
  return <>
    <Hits title={t('favourites')} list={favourites} choose={choose} />
    {deck && <Hits title={deck.name} list={deck.tokens.map((x) => x.def)} choose={choose} />}
    <Hits title={t('recent')} list={recent.slice(0, 9)} choose={choose} />
    <Hits title={t('common')} list={common} choose={choose} />
  </>;
}

function SourceTab({ q, choose }: { q: string; choose: (d: TokenDef) => void }) {
  const { sources, tokens } = useLibrary();
  const names = useMemo(() => searchSources(sources, q), [sources, q]);
  const [live, setLive] = useState<{ q: string; state: 'busy' | 'offline' | { name: string; tokens: TokenDef[] } | null } | null>(null);
  const ask = async () => {
    setLive({ q, state: 'busy' });
    try { setLive({ q, state: await tokensOfCard(q) }); }
    catch { setLive({ q, state: 'offline' }); }
  };
  const mine = live?.q === q ? live.state : undefined;
  return <>
    {names.map((n) => <Hits key={n} title={n} list={sources[n].map((i) => tokens[i])} choose={choose} />)}
    {q.trim().length > 1 && <div className="note">
      {!names.length && mine === undefined && <p>{t('noSource', { q })}</p>}
      {mine === 'busy' ? <p>{t('searching')}</p> : mine === 'offline' ? <p>{t('offline')}</p>
        : mine === null ? <p>{t('noHits', { q })}</p>
        : mine ? (mine.tokens.length ? <Hits title={mine.name} list={mine.tokens} choose={choose} /> : <p>{t('noTokens', { name: mine.name })}</p>)
        : <button className="plain" onClick={ask}><Search />{t('askScryfall')}</button>}
    </div>}
  </>;
}

function CardTab({ q, choose }: { q: string; choose: (d: TokenDef) => void }) {
  const slow = useDebounced(q.trim(), 450);
  const recent = usePrefs((s) => s.recent).filter((d) => d.kind === 'card');
  const [r, setR] = useState<{ list: TokenDef[]; state: 'idle' | 'busy' | 'offline' | 'done' }>({ list: [], state: 'idle' });
  useEffect(() => {
    if (slow.length < 2) { setR({ list: [], state: 'idle' }); return; }
    const stop = new AbortController();
    setR((x) => ({ ...x, state: 'busy' }));
    searchCards(slow, stop.signal).then(
      (list) => { if (!stop.signal.aborted) setR({ list, state: 'done' }); },
      () => { if (!stop.signal.aborted) setR({ list: [], state: 'offline' }); });
    return () => stop.abort();
  }, [slow]);
  // Only what belongs to the current text may be touched, or a quick tap picks the previous result.
  const typed = q.trim();
  const state = typed.length < 2 ? 'idle' : typed !== slow || r.state === 'idle' ? 'busy' : r.state;
  return <>
    {state === 'idle' && <><p className="note">{t('cardHint')}</p><Hits title={t('recent')} list={recent} choose={choose} /></>}
    {state === 'busy' && <p className="note">{t('searching')}</p>}
    {state === 'offline' && <p className="note">{t('offline')}</p>}
    {state === 'done' && !r.list.length && <p className="note">{t('noHits', { q: slow })}</p>}
    {state === 'done' && <Hits list={r.list} choose={choose} />}
  </>;
}

const BASICS = /^(snow-covered )?(plains|island|swamp|mountain|forest|wastes)$/i;

function DeckTab({ choose }: { choose: (d: TokenDef) => void }) {
  const { decks, activeDeck } = usePrefs();
  const deck = decks.find((d) => d.id === activeDeck);
  const [adding, setAdding] = useState(!decks.length);
  const [text, setText] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [report, setReport] = useState<{ missing: string[]; fx: number; none: boolean } | null>(null);

  const run = async () => {
    const names = parseDeck(text).filter((n) => !BASICS.test(n));
    setBusy(t('deckReading', { n: names.length }));
    const by = new Map<string, { def: TokenDef; from: string[] }>();
    const put = (card: string, list: TokenDef[]) => list.forEach((d) => {
      const e = by.get(d.key) ?? { def: slim(d), from: [] };
      if (!e.from.includes(card)) e.from.push(card);
      by.set(d.key, e);
    });
    const local = (n: string) => { const s = sourceTokens(n); if (s) put(s.name, s.tokens); return !!s; };
    const cards = names.filter((n) => local(n));
    const open = names.filter((n) => !cards.includes(n));
    let missing: string[] = [];
    try {
      const r = await tokensOfCards(open);
      r.found.forEach((list, card) => { cards.push(card); put(card, list); });
      // Whatever the exact lookup does not know may be a German name.
      for (const [i, n] of r.missing.entries()) {
        setBusy(`${t('deckReading', { n: r.missing.length })} (${i + 1})`);
        const en = await englishName(n);
        if (!en) { missing.push(n); continue; }
        cards.push(en);
        if (!local(en)) (await tokensOfCards([en])).found.forEach((list, card) => put(card, list));
      }
    } catch { missing = open.filter((n) => !cards.includes(n)); }

    const fx = cards.flatMap(effectsOf);
    act(t('hFx'), (g) => {
      const add = fx.filter((p) => !g.effects.some((e) => e.name === p.name && e.kind === p.kind));
      return add.length ? { ...g, effects: [...g.effects, ...add.map((p) => ({ ...p, id: B.uid(), on: false, copies: 1 }))] } : g;
    });
    const id = B.uid();
    const list = [...by.values()].sort((a, b) => b.from.length - a.from.length);
    if (list.length || fx.length) {
      usePrefs.setState((s) => ({ decks: [...s.decks, { id, name: name.trim() || cards[0] || t('deckNew'), tokens: list, cards }], activeDeck: id }));
      setAdding(false);
      setText('');
      setName('');
    }
    setReport({ missing, fx: new Set(fx.map((p) => p.name)).size, none: !list.length });
    setBusy(null);
  };

  return <>
    {decks.length > 0 && <div className="wrap">
      {decks.map((d) => <button key={d.id} className="pill" aria-pressed={!adding && d.id === activeDeck} onClick={() => { usePrefs.setState({ activeDeck: d.id }); setAdding(false); setReport(null); }}>{d.name}</button>)}
      <button className="pill" aria-pressed={adding} onClick={() => { setAdding(true); setReport(null); }}>{t('deckNew')}</button>
    </div>}
    {report && <div className="note">
      {report.none && <p>{t('deckNone')}</p>}
      {report.fx > 0 && <p>{t('deckFx', { n: report.fx })}</p>}
      {report.missing.length > 0 && <p>{t('deckMissing')}: {report.missing.join(', ')}</p>}
    </div>}
    {adding ? <div className="form">
      {!decks.length && <p className="note">{t('deckEmpty')}</p>}
      <label>{t('deckName')}<input value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label>{t('deckPaste')}<textarea rows={9} value={text} onChange={(e) => setText(e.target.value)} placeholder={'1 Krenko, Mob Boss\n1 Doubling Season\n1 Pest Summoning'} spellCheck={false} /></label>
      <button className="primary" disabled={!text.trim() || !!busy} onClick={run}>{busy ?? t('deckRead')}</button>
    </div> : deck && <>
      <Hits list={deck.tokens.map((x) => x.def)} choose={choose} from={(d) => deck.tokens.find((x) => x.def.key === d.key)!.from.join(', ')} />
      <button className="plain quiet" onClick={() => { usePrefs.setState({ decks: decks.filter((d) => d.id !== deck.id), activeDeck: null }); setAdding(decks.length === 1); }}><Trash2 />{t('deckDelete')}</button>
    </>}
  </>;
}

const COLOR_KEYS = ['W', 'U', 'B', 'R', 'G'];

function CustomTab({ choose }: { choose: (d: TokenDef) => void }) {
  const [f, set] = useState({ name: '', type: 'Creature — ', p: '1', t: '1', text: '', colors: [] as string[] });
  const creature = /creature|vehicle/i.test(f.type);
  const go = () => {
    const faces = [{ ...f, name: f.name.trim(), type: f.type.replace(/[\s—-]+$/, ''), p: creature ? f.p || '0' : null, t: creature ? f.t || '0' : null }];
    choose({ key: `custom-${faceKey(faces)}`, kind: 'custom', faces, prints: [], oids: [] });
  };
  return (
    <div className="form">
      <label>{t('customName')}<input value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} /></label>
      <label>{t('customType')}<input value={f.type} onChange={(e) => set({ ...f, type: e.target.value })} /></label>
      {creature && <div className="pair">
        <label>{t('power')}<input inputMode="numeric" value={f.p} onChange={(e) => set({ ...f, p: e.target.value })} /></label>
        <label>{t('toughness')}<input inputMode="numeric" value={f.t} onChange={(e) => set({ ...f, t: e.target.value })} /></label>
      </div>}
      <div className="wrap" role="group" aria-label={t('colours')}>
        {COLOR_KEYS.map((c) => <button key={c} className="pill" aria-pressed={f.colors.includes(c)} onClick={() => set({ ...f, colors: f.colors.includes(c) ? f.colors.filter((x) => x !== c) : [...f.colors, c] })}><Pips colors={[c]} />{c}</button>)}
      </div>
      <label>{t('customText')}<textarea rows={3} value={f.text} onChange={(e) => set({ ...f, text: e.target.value })} placeholder="Flying, haste" /></label>
      <button className="primary" disabled={!f.name.trim()} onClick={go}>{t('useCustom')}</button>
    </div>
  );
}

export function PrintPicker({ def, face, value, onChange }: { def: TokenDef; face: number; value: Print | null; onChange: (p: Print) => void }) {
  const [prints, setPrints] = useState(def.prints);
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  if (!prints.length) return null;
  const load = async () => {
    setState('busy');
    try { setPrints(await allPrints({ ...def, prints })); } catch { toast(t('offline')); }
    setState('done');
  };
  return (
    <div className="prints">
      {prints.map((p) => (
        <button key={p.id + (p.back ? 'b' : '')} aria-pressed={p.id === value?.id && !!p.back === !!value?.back} onClick={() => onChange(p)} aria-label={`${p.set.toUpperCase()} ${p.cn}, ${p.artist}`}>
          <FaceArt face={def.faces[face] ?? def.faces[0]} print={p} index={face} size="thumb" lazy />
          <small>{p.set.toUpperCase()}</small>
        </button>
      ))}
      {def.oids.length > 0 && (def.kind === 'card' || prints.length === 1) && state !== 'done' && <button className="plain" disabled={state === 'busy'} onClick={load}>{t(state === 'busy' ? 'searching' : 'allPrints')}</button>}
    </div>
  );
}

function Setup({ base, back }: { base: TokenDef; back: () => void }) {
  const g = useGame((s) => s.game);
  const [face, setFace] = useState(0);
  const [change, setChange] = useState<CopyChange>({});
  const def = useMemo(() => copyVariant(base, change), [base, change]);
  const f = def.faces[face] ?? def.faces[0];
  const start = (x: typeof f): Record<string, number> => {
    if (x.loyalty && parseInt(x.loyalty, 10)) return { loyalty: parseInt(x.loyalty, 10) };
    // A bare 0/0 would die at once, so the counters belong to creating it.
    return x.t === '0' && !selfScaling(x.text) ? { [PLUS]: 1 } : {};
  };
  const [r, set] = useState<Omit<CreateRequest, 'def' | 'face'>>({
    amount: 1, print: base.prints[0] ?? null, base: null, counters: start(base.faces[0]), tapped: false, attacking: false, haste: false, leave: null, fx: true,
  });
  const req: CreateRequest = { ...r, def, face };
  const plan = B.planCreate(g, req, findToken);
  const main = plan.lines.find((l) => l.main);
  const patch = (p: Partial<typeof r>) => set((x) => ({ ...x, override: undefined, ...p }));
  const printed = { p: parseInt(f.p ?? '0', 10) || 0, t: parseInt(f.t ?? '0', 10) || 0 };
  const creature = /creature/i.test(f.type);
  const legendary = base.faces.some((x) => /legendary/i.test(x.type));

  const go = () => {
    const ready = { ...req, def: slim(def, r.print) };
    // Planned again on the slim definition, so the board only stores what it needs.
    const p = B.planCreate(useGame.getState().game, ready, (n) => { const d = findToken(n); return d && slim(d); });
    act(t('hCreate', { n: p.total, name: f.name }), (x) => B.create(x, ready, p));
    remember(slim(base, r.print));
    toast(t('entersToast', { n: p.lines.map((l) => `${l.count} ${l.def.faces[l.main && l.def.key === def.key ? face : 0].name}`).join(', ') }));
    close();
  };

  return (
    <Modal wide title={<><button className="icon" onClick={back} aria-label={t('back')}><ArrowLeft /></button>{f.name}</>}
      footer={<>
        <div className="math">
          {plan.math && <span>{plan.math}</span>}
          {plan.lines.filter((l) => !l.main).map((l) => <span key={l.def.key}>{t('plus', { n: l.count, name: l.def.faces[0].name })}</span>)}
        </div>
        <button className="primary big" disabled={plan.total < 1} onClick={go}>{plan.total === 1 ? t('create1') : t('createN', { n: plan.total })}</button>
      </>}>
      <div className="setup">
        <div className="setup-card"><FaceArt face={f} print={r.print} index={face} size="display" /><Origin type={f.type} copy={def.kind === 'card'} change={def.change} base={r.base} /></div>
        <div className="setup-form">
          <Row label={t('amount')}><Stepper label={t('amount')} min={0} value={r.amount} onChange={(amount) => patch({ amount })} /></Row>
          {(plan.math || r.override !== undefined) && <Row label={t('finalNumber')} hint={plan.math ?? undefined}>
            <Stepper label={t('finalNumber')} min={0} value={r.override ?? main?.count ?? 0} onChange={(override) => patch({ override })} />
          </Row>}
          {base.faces.length > 1 && <Row label={t('startFace')}>
            <Seg label={t('startFace')} value={face} options={base.faces.map((x, i) => [i, x.name])} onChange={(i) => { setFace(i); patch({ counters: start(base.faces[i]) }); }} />
          </Row>}
          <Row label={t('entersWith')}><CounterEditor value={r.counters} onChange={(counters) => patch({ counters })} /></Row>
          {(creature || f.p !== null) && <Row label={t('baseSize')} hint={`${t('printed')}: ${f.p ?? '–'}/${f.t ?? '–'}`}>
            <Stepper label={t('power')} min={0} value={r.base?.p ?? printed.p} onChange={(p) => patch({ base: { p, t: r.base?.t ?? printed.t } })} />
            <Stepper label={t('toughness')} min={0} value={r.base?.t ?? printed.t} onChange={(n) => patch({ base: { p: r.base?.p ?? printed.p, t: n } })} />
          </Row>}
          {base.kind === 'card' && <Row label={t('copyAs')}>
            <div className="wrap">
              {legendary && <button className="pill" aria-pressed={!!change.nonlegendary} onClick={() => setChange({ ...change, nonlegendary: !change.nonlegendary })}>{t('notLegendary')}</button>}
              <button className="pill" aria-pressed={change.color === 'W' && change.addTypes === 'Zombie'} onClick={() => { setChange({ ...change, color: 'W', addTypes: 'Zombie' }); patch({ base: null }); }}>{t('embalm')}</button>
              <button className="pill" aria-pressed={change.color === 'B' && change.addTypes === 'Zombie'} onClick={() => { setChange({ ...change, color: 'B', addTypes: 'Zombie' }); patch({ base: { p: 4, t: 4 } }); }}>{t('eternalize')}</button>
              <button className="pill" aria-pressed={r.base?.p === 1 && r.base.t === 1 && !change.color} onClick={() => { setChange({ nonlegendary: change.nonlegendary }); patch({ base: { p: 1, t: 1 } }); }}>{t('offspring')}</button>
              {(change.color || r.base) && <button className="pill" onClick={() => { setChange({ nonlegendary: change.nonlegendary }); patch({ base: null }); }}>{t('asOriginal')}</button>}
            </div>
            <input className="text" value={change.addTypes ?? ''} placeholder={t('addTypes')} aria-label={t('addTypes')} onChange={(e) => setChange({ ...change, addTypes: e.target.value })} />
          </Row>}
          <Row label={t('state')}>
            <div className="wrap">
              <button className="pill" aria-pressed={r.tapped} onClick={() => patch({ tapped: !r.tapped })}>{t('tapped')}</button>
              {creature && <button className="pill" aria-pressed={r.attacking} onClick={() => patch({ attacking: !r.attacking })}>{t('attacking')}</button>}
              {creature && <button className="pill" aria-pressed={r.haste} onClick={() => patch({ haste: !r.haste })}>{t('haste')}</button>}
            </div>
          </Row>
          <Row label={t('atEnd')}>
            <Seg<Leave | 'no'> label={t('atEnd')} value={r.leave ?? 'no'} options={[['no', t('stays')], ['sac', t('sacrifice')], ['exile', t('exile')]]} onChange={(v) => patch({ leave: v === 'no' ? null : v })} />
          </Row>
          {g.effects.some((e) => e.on) && <Toggle on={r.fx} onChange={(fx) => patch({ fx })}>{t('applyFx')}</Toggle>}
          {base.prints.length > 0 && <><h3>{t('print')}</h3><PrintPicker def={base} face={face} value={r.print} onChange={(print) => set((x) => ({ ...x, print }))} /></>}
        </div>
      </div>
    </Modal>
  );
}
