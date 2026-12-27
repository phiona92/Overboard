import { ArrowLeft, ClipboardPaste, Search, Star, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import * as B from '../domain/board.ts';
import type { CreateRequest } from '../domain/board.ts';
import { parseDeck } from '../domain/deck.ts';
import { deckCodeIn, decodeDeck } from '../domain/handoff.ts';
import type { Handoff } from '../domain/handoff.ts';
import { COMMON_KEYWORDS, faceKey, selfScaling } from '../domain/tokens.ts';
import type { CopyChange, Leave, Print, TokenDef } from '../domain/types.ts';
import { PLUS } from '../domain/types.ts';
import { copyVariant } from '../data/convert.ts';
import { findToken, full, slim, useLibrary } from '../data/library.ts';
import { searchNames, searchTokens } from '../data/search.ts';
import { allPrints, searchCards, tokensOfCard } from '../data/scryfall.ts';
import { colorName, kwLabel, t } from '../i18n.ts';
import { cardName, faceName, toEnglishTypes, typeLine } from '../names.ts';
import { deleteDeck, remember, setProfile, toggleFavourite, usePrefs } from '../store.ts';
import type { Dialog } from '../store.ts';
import { FaceArt, Origin, Pips } from './Card.tsx';
import { Modal, Row, Seg, Stepper, Toggle, useDebounced } from './controls.tsx';
import { CounterEditor } from './Counters.tsx';
import { Field } from './field.tsx';
import { importDeck } from './importDeck.ts';
import { useGame, useRivals, useSeat, useSeatData, useShared } from './seat.tsx';

type Tab = NonNullable<Extract<Dialog, { type: 'add' }>['tab']>;

export function AddDialog({ tab: first = 'token', handoff }: { tab?: Tab; /** A deck that came in through a link. */ handoff?: Handoff }) {
  const shared = useShared();
  const [tab, setTab] = useState<Tab>(first);
  const [q, setQ] = useState('');
  const [pick, setPick] = useState<TokenDef | null>(null);
  const choose = (d: TokenDef) => setPick(d.kind === 'card' || d.kind === 'custom' ? d : full(d));
  const tabs: [Tab, string][] = [['token', t('tabToken')], ['source', t('tabSource')], ['card', t('tabCard')], ['deck', t('tabDeck')], ['custom', t('tabCustom')]];
  const hint = t(tab === 'token' ? 'searchToken' : tab === 'source' ? 'searchSource' : 'searchCard');
  // With several players room is scarce, so the search takes the place of the title.
  const search = tab !== 'deck' && tab !== 'custom' && (
    <div className="search">
      <Search aria-hidden />
      <Field search autoFocus className="" value={q} onChange={setQ} placeholder={hint} label={hint} />
      {q && <button className="icon slim" onClick={() => setQ('')} aria-label={t('clear')}><X /></button>}
    </div>
  );
  if (pick) return <Setup key={pick.key} base={pick} back={() => setPick(null)} />;
  return (
    <Modal wide title={shared && search ? search : t('addToken')} strip={!!search}>
      <Seg label={t('addToken')} value={tab} options={tabs} onChange={setTab} />
      {!shared && search}
      {tab === 'token' && <TokenTab q={q} choose={choose} />}
      {tab === 'source' && <SourceTab q={q} choose={choose} />}
      {tab === 'card' && <CardTab q={q} choose={choose} />}
      {tab === 'deck' && <DeckTab choose={choose} handoff={handoff} />}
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
                  <strong>{d.faces.map(faceName).join(' // ')}</strong>
                  <span className="hit-meta">{f.p !== null && <b>{f.p}/{f.t}</b>}<Pips colors={f.colors} />{typeLine(f.type)}</span>
                  <small>{from ? from(d) : f.text.replace(/\([^)]*\)/g, '').trim()}</small>
                </span>
              </button>
              <button className="star" aria-pressed={on} aria-label={`${t('favourites')}: ${faceName(f)}`} onClick={() => toggleFavourite(slim(d))}><Star /></button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function TokenTab({ q, choose }: { q: string; choose: (d: TokenDef) => void }) {
  const { tokens, sources, german } = useLibrary();
  const names = useMemo(() => Object.keys(sources), [sources]);
  const { favourites, decks } = usePrefs(), { recent, deck: mine } = useSeatData();
  const deck = decks.find((d) => d.id === mine);
  const hits = useMemo(() => searchTokens(tokens, q, german), [tokens, q, german]);
  // A card that makes tokens is often what comes to mind first, so its tokens show up here as well.
  const cards = useMemo(() => (q.trim().length > 2 ? searchNames(names, q, german, 5) : []), [names, q, german]);
  const common = useMemo(() => [...tokens].filter((d) => d.kind === 'token').sort((a, b) => b.prints.length - a.prints.length).slice(0, 18), [tokens]);
  if (q.trim()) return hits.length || cards.length ? <>
    <Hits list={hits} choose={choose} />
    {cards.map((n) => <Hits key={n} title={t('madeBy', { name: cardName(n) })} list={sources[n].map((i) => tokens[i])} choose={choose} />)}
  </> : <p className="note">{t('noHits', { q })}</p>;
  return <>
    {deck && <Hits title={deck.name} list={deck.tokens.map((x) => x.def)} choose={choose} />}
    <Hits title={t('favourites')} list={favourites} choose={choose} />
    <Hits title={t('recent')} list={recent.slice(0, 9)} choose={choose} />
    <Hits title={t('common')} list={common} choose={choose} />
  </>;
}

function SourceTab({ q, choose }: { q: string; choose: (d: TokenDef) => void }) {
  const { sources, tokens, german } = useLibrary();
  const all = useMemo(() => Object.keys(sources), [sources]);
  const names = useMemo(() => searchNames(all, q, german), [all, q, german]);
  const [live, setLive] = useState<{ q: string; state: 'busy' | 'offline' | { name: string; tokens: TokenDef[] } | null } | null>(null);
  const ask = async () => {
    setLive({ q, state: 'busy' });
    try { setLive({ q, state: await tokensOfCard(q) }); }
    catch { setLive({ q, state: 'offline' }); }
  };
  const mine = live?.q === q ? live.state : undefined;
  return <>
    {names.map((n) => <Hits key={n} title={cardName(n)} list={sources[n].map((i) => tokens[i])} choose={choose} />)}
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
  const recent = useSeatData().recent.filter((d) => d.kind === 'card');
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

function DeckTab({ choose, handoff }: { choose: (d: TokenDef) => void; handoff?: Handoff }) {
  const seat = useSeat(), activeDeck = useSeatData().deck;
  const decks = usePrefs((s) => s.decks);
  const deck = decks.find((d) => d.id === activeDeck);
  const [adding, setAdding] = useState(!decks.length);
  const [text, setText] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [report, setReport] = useState<{ missing: string[]; fx: number; none: boolean } | null>(null);

  const take = async (names: string[], title: string, id?: string) => {
    setAdding(true);
    setReport(null);
    const before = usePrefs.getState().decks;
    const r = await importDeck(seat, names, title, setBusy, id);
    if (usePrefs.getState().decks !== before) { setAdding(false); setText(''); setName(''); }
    setReport(r);
    setBusy(null);
  };
  const run = async (from = text) => {
    const code = deckCodeIn(from);
    if (!code) return take(parseDeck(from), name);
    try { const d = await decodeDeck(code); await take(d.cards, name.trim() || d.name, d.id); } catch { seat.toast(t('deckLinkBad')); }
  };
  /** One tap for a deck copied in Manahoard. Installed on an iPhone, the clipboard is all the two apps share. */
  const paste = async () => {
    try {
      const s = await navigator.clipboard.readText();
      if (!s.trim()) return seat.toast(t('pasteEmpty'));
      setText(s);
      if (deckCodeIn(s)) await run(s);
    } catch { seat.toast(t('pasteDenied')); }
  };
  useEffect(() => { if (handoff) void take(handoff.cards, handoff.name, handoff.id); }, [handoff]);

  return <>
    {decks.length > 0 && <div className="wrap">
      {decks.map((d) => <button key={d.id} className="pill" aria-pressed={!adding && d.id === activeDeck} onClick={() => { setProfile(seat.i, { deck: d.id }); setAdding(false); setReport(null); }}>{d.name}</button>)}
      <button className="pill" aria-pressed={adding} onClick={() => { setAdding(true); setReport(null); }}>{t('deckNew')}</button>
    </div>}
    {report && <div className="note">
      {report.none && <p>{t('deckNone')}</p>}
      {report.fx > 0 && <p>{t('deckFx', { n: report.fx })}</p>}
      {report.missing.length > 0 && <p>{t('deckMissing')}: {report.missing.join(', ')}</p>}
    </div>}
    {adding ? <div className="form">
      {!decks.length && <p className="note">{t('deckEmpty')}</p>}
      <button className="plain" disabled={!!busy} onClick={() => void paste()}><ClipboardPaste />{busy ?? t('pasteDeck')}</button>
      <div className="labelled"><span>{t('deckName')}</span><Field value={name} onChange={setName} label={t('deckName')} /></div>
      <label>{t('deckPaste')}<textarea rows={9} value={text} onChange={(e) => setText(e.target.value)} placeholder={'1 Krenko, Mob Boss\n1 Doubling Season\n1 Pest Summoning'} spellCheck={false} /></label>
      <button className="primary" disabled={!text.trim() || !!busy} onClick={() => void run()}>{busy ?? t('deckRead')}</button>
    </div> : deck && <>
      <Hits list={deck.tokens.map((x) => x.def)} choose={choose} from={(d) => deck.tokens.find((x) => x.def.key === d.key)!.from.map(cardName).join(', ')} />
      <button className="plain quiet" onClick={() => { deleteDeck(deck.id); setAdding(decks.length === 1); }}><Trash2 />{t('deckDelete')}</button>
    </>}
  </>;
}

const COLOR_KEYS = ['W', 'U', 'B', 'R', 'G'];

const KINDS = ['Legendary', 'Enchantment', 'Artifact', 'Land', 'Planeswalker', 'Creature'];

function CustomTab({ choose }: { choose: (d: TokenDef) => void }) {
  const [f, set] = useState({ name: '', kinds: ['Creature'], sub: '', p: '1', t: '1', text: '', kw: [] as string[], colors: [] as string[] });
  const sub = toEnglishTypes(f.sub), creature = f.kinds.includes('Creature') || /\bVehicle\b/.test(sub);
  const flip = (l: string[], x: string) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]);
  const go = () => {
    const type = KINDS.filter((k) => f.kinds.includes(k)).join(' ') + (sub ? ` — ${sub}` : '');
    const text = [f.kw.map((k, i) => (i ? k : k[0].toUpperCase() + k.slice(1))).join(', '), f.text.trim()].filter(Boolean).join('\n');
    const faces = [{ name: f.name.trim() || sub, type, text, colors: f.colors, p: creature ? f.p || '0' : null, t: creature ? f.t || '0' : null }];
    choose({ key: `custom-${faceKey(faces)}`, kind: 'custom', faces, prints: [], oids: [] });
  };
  return (
    <div className="form">
      <div className="labelled"><span>{t('customName')}</span><Field value={f.name} onChange={(name) => set({ ...f, name })} label={t('customName')} placeholder={f.sub} /></div>
      <div className="labelled"><span>{t('customType')}</span>
        <div className="wrap" role="group" aria-label={t('customType')}>{KINDS.map((k) => <button key={k} className="pill" aria-pressed={f.kinds.includes(k)} onClick={() => set({ ...f, kinds: flip(f.kinds, k) })}>{typeLine(k)}</button>)}</div>
        <Field value={f.sub} onChange={(v) => set({ ...f, sub: v })} label={t('customSub')} placeholder={t('customSub')} />
      </div>
      {creature && <div className="pair">
        <div className="labelled"><span>{t('power')}</span><Field mode="number" value={f.p} onChange={(p) => set({ ...f, p })} label={t('power')} /></div>
        <div className="labelled"><span>{t('toughness')}</span><Field mode="number" value={f.t} onChange={(v) => set({ ...f, t: v })} label={t('toughness')} /></div>
      </div>}
      <div className="wrap" role="group" aria-label={t('colours')}>
        {COLOR_KEYS.map((c) => <button key={c} className="pill" aria-pressed={f.colors.includes(c)} onClick={() => set({ ...f, colors: flip(f.colors, c) })}><Pips colors={[c]} />{colorName(c)}</button>)}
      </div>
      <div className="labelled"><span>{t('keywords')}</span>
        <div className="wrap">{COMMON_KEYWORDS.map((k) => <button key={k} className="pill" aria-pressed={f.kw.includes(k)} onClick={() => set({ ...f, kw: flip(f.kw, k) })}>{kwLabel(k)}</button>)}</div>
      </div>
      <div className="labelled"><span>{t('customText')}</span><Field lines={3} value={f.text} onChange={(text) => set({ ...f, text })} label={t('customText')} /></div>
      <button className="primary" disabled={(!f.name.trim() && !sub) || !f.kinds.length} onClick={go}>{t('useCustom')}</button>
    </div>
  );
}

export function PrintPicker({ def, face, value, onChange }: { def: TokenDef; face: number; value: Print | null; onChange: (p: Print) => void }) {
  const seat = useSeat();
  const [prints, setPrints] = useState(def.prints);
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  if (!prints.length) return null;
  const load = async () => {
    setState('busy');
    try { setPrints(await allPrints({ ...def, prints })); } catch { seat.toast(t('offline')); }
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
  const seat = useSeat(), g = useGame(), rivals = useRivals();
  const [face, setFace] = useState(0);
  const [change, setChange] = useState<CopyChange>({});
  /** The added types as typed, which may be German; pressing Embalm and the like starts them afresh. */
  const [types, setTypes] = useState<string | null>(null);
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
    const p = B.planCreate(seat.game(), ready, (n) => { const d = findToken(n); return d && slim(d); });
    seat.act(t('hCreate', { n: p.total, name: faceName(f) }), (x) => B.create(x, ready, p));
    remember(seat.i, slim(base, r.print));
    seat.toast(t('entersToast', { n: p.lines.map((l) => `${l.count} ${faceName(l.def.faces[l.main && l.def.key === def.key ? face : 0])}`).join(', ') }), true);
    seat.close();
  };

  return (
    <Modal wide title={<><button className="icon" onClick={back} aria-label={t('back')}><ArrowLeft /></button>{faceName(f)}</>}
      footer={<>
        <div className="math">
          {plan.math && <span>{plan.math}</span>}
          {plan.lines.filter((l) => !l.main).map((l) => <span key={l.def.key}>{t('plus', { n: l.count, name: faceName(l.def.faces[0]) })}</span>)}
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
            <Seg label={t('startFace')} value={face} options={base.faces.map((x, i) => [i, faceName(x)])} onChange={(i) => { setFace(i); patch({ counters: start(base.faces[i]) }); }} />
          </Row>}
          <Row label={t('entersWith')}><CounterEditor value={r.counters} onChange={(counters) => patch({ counters })} /></Row>
          {(creature || f.p !== null) && <Row label={t('baseSize')} hint={`${t('printed')}: ${f.p ?? '–'}/${f.t ?? '–'}`}>
            <Stepper label={t('power')} min={0} value={r.base?.p ?? printed.p} onChange={(p) => patch({ base: { p, t: r.base?.t ?? printed.t } })} />
            <Stepper label={t('toughness')} min={0} value={r.base?.t ?? printed.t} onChange={(n) => patch({ base: { p: r.base?.p ?? printed.p, t: n } })} />
          </Row>}
          {base.kind === 'card' && <Row label={t('copyAs')}>
            <div className="wrap">
              {legendary && <button className="pill" aria-pressed={!!change.nonlegendary} onClick={() => setChange({ ...change, nonlegendary: !change.nonlegendary })}>{t('notLegendary')}</button>}
              <button className="pill" aria-pressed={change.color === 'W' && change.addTypes === 'Zombie'} onClick={() => { setTypes(null); setChange({ ...change, color: 'W', addTypes: 'Zombie' }); patch({ base: null }); }}>{t('embalm')}</button>
              <button className="pill" aria-pressed={change.color === 'B' && change.addTypes === 'Zombie'} onClick={() => { setTypes(null); setChange({ ...change, color: 'B', addTypes: 'Zombie' }); patch({ base: { p: 4, t: 4 } }); }}>{t('eternalize')}</button>
              <button className="pill" aria-pressed={r.base?.p === 1 && r.base.t === 1 && !change.color} onClick={() => { setTypes(null); setChange({ nonlegendary: change.nonlegendary }); patch({ base: { p: 1, t: 1 } }); }}>{t('offspring')}</button>
              {(change.color || r.base) && <button className="pill" onClick={() => { setTypes(null); setChange({ nonlegendary: change.nonlegendary }); patch({ base: null }); }}>{t('asOriginal')}</button>}
            </div>
            <Field value={types ?? (change.addTypes ? change.addTypes.split(' ').map(cardName).join(' ') : '')} placeholder={t('addTypes')} label={t('addTypes')} onChange={(v) => { setTypes(v); setChange({ ...change, addTypes: toEnglishTypes(v) }); }} />
          </Row>}
          <Row label={t('state')}>
            <div className="wrap">
              <button className="pill" aria-pressed={r.tapped} onClick={() => patch({ tapped: !r.tapped })}>{t('tapped')}</button>
              {creature && <button className="pill" aria-pressed={r.attacking} onClick={() => patch({ attacking: !r.attacking, target: g.combat?.target ?? rivals[0]?.id })}>{t('attacking')}</button>}
              {creature && r.attacking && <div className="wrap" role="radiogroup" aria-label={t('attackWhom')}>
                {rivals.map((x) => <button key={x.id} role="radio" className="pill" aria-checked={(r.target ?? g.combat?.target ?? rivals[0].id) === x.id} onClick={() => patch({ target: x.id })}><i className="dot" style={{ background: x.color }} />{x.name}</button>)}
              </div>}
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
