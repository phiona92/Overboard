import { Ellipsis, Import, Minus, Plus, RotateCcw, RotateCw } from 'lucide-react';
import * as B from '../domain/board.ts';
import { fitGrid } from '../domain/layout.ts';
import { toView } from '../domain/share.ts';
import { canAttack, countOf, doomed, faceOf, isResource, legendClash } from '../domain/tokens.ts';
import type { Game, Stack } from '../domain/types.ts';
import { findToken } from '../data/library.ts';
import { t } from '../i18n.ts';
import { act, open, useGame, usePrefs, useUi } from '../store.ts';
import type { Scope } from '../store.ts';
import { cycleScope, leave, minusOne, plusOne, scopeOf, tap } from './actions.ts';
import { useSize } from './controls.tsx';
import { Glyph } from './Glyph.tsx';
import { Tile } from './Tile.tsx';

function Buttons({ s, scope }: { s: Stack; scope: Scope }) {
  const n = scope === 'all' ? s.count : scope;
  return (
    <>
      <button className="scope" disabled={s.count === 1} onClick={() => cycleScope(s, scope)} aria-label={t('scopeHint', { n })}>{scope === 'all' ? t('all') : scope}</button>
      <button onClick={() => tap(s, scope)} aria-label={t(s.tapped ? 'untap' : 'tap')}>{s.tapped ? <RotateCcw /> : <RotateCw />}<span>{t(s.tapped ? 'untap' : 'tap')}</span></button>
      <button onClick={() => plusOne(s, scope)}><b>+1</b></button>
      <button onClick={() => minusOne(s, scope)}><b>−1</b></button>
      <button onClick={() => open({ type: 'detail', id: s.id, n })} aria-label={t('more')}><Ellipsis /><span>{t('more')}</span></button>
    </>
  );
}

export function opponentName(i: number) {
  return usePrefs.getState().opponents[i] || t('opponent', { n: i + 1 });
}

export function Board() {
  const g = useGame((s) => s.game);
  const { scope, selected } = useUi();
  const [ref, size] = useSize<HTMLDivElement>();
  const tiles = g.stacks.filter((s) => !isResource(g, s));
  const views = new Map(tiles.map((s) => [s.id, toView(g, s.id)]));
  const grid = fitGrid(tiles.length, size.w, size.h, { allowRail: size.w > 560, notes: [...views.values()].some((v) => v.origin) });
  const clash = legendClash(g);
  const phase = g.combat?.phase;

  const onCard = (s: Stack) => {
    if (phase === 'declare') act(t('attack'), (x) => B.toggleAttack(x, s.id, scopeOf(s, scope)).game);
    else if (phase === 'fight' && s.atk !== null) act(t('losses'), (x) => B.markLoss(x, s.id));
    else if (grid.rail) open({ type: 'detail', id: s.id, n: s.count });
    else useUi.setState({ selected: selected === s.id ? null : s.id });
  };

  const chosen = tiles.find((s) => s.id === selected);
  return (
    <>
      <div ref={ref} className={grid.scroll ? 'grid-wrap scrolls' : 'grid-wrap'}>
        {tiles.length === 0 ? <Empty /> : (
          <div className="grid" style={{ gridTemplateColumns: `repeat(${grid.cols}, auto)` }}>
            {tiles.map((s) => {
              const doom = doomed(g, s);
              const sc = scopeOf(s, scope);
              return (
                <Tile
                  key={s.id} v={views.get(s.id)!} height={grid.cardH} foot={grid.foot}
                  selected={!grid.rail && !phase && selected === s.id}
                  ready={phase === 'declare' && s.atk === null && canAttack(g, s)}
                  attack={s.atk === null ? null : opponentName(s.atk)}
                  losses={g.combat?.losses[s.id]}
                  pinned={!!s.pin} legend={clash.has(faceOf(g, s).name)}
                  leave={s.leave && t(s.leave === 'sac' ? 'leaveSac' : 'leaveExile')}
                  doom={doom && t(doom === 'toughness' ? 'diesT' : 'diesD')}
                  onDoom={() => leave(s, 'all', 'die')}
                  onCard={() => onCard(s)}
                  onCount={() => open({ type: 'count', id: s.id })}
                  rail={grid.rail && <div className="rail"><Buttons s={s} scope={sc} /></div>}
                />
              );
            })}
          </div>
        )}
      </div>
      {!grid.rail && !phase && chosen && (
        <div className="dock" role="toolbar" aria-label={faceOf(g, chosen).name}>
          <strong>{faceOf(g, chosen).name}<small>×{chosen.count}</small></strong>
          <div className="dock-keys"><Buttons s={chosen} scope={scopeOf(chosen, scope)} /></div>
        </div>
      )}
    </>
  );
}

const Empty = () => (
  <div className="empty">
    <h1>Overboard</h1>
    <p className="slogan">When your board gets out of hand.</p>
    <p>{t('emptyText')}</p>
    <div>
      <button className="primary" onClick={() => open({ type: 'add' })}><Plus />{t('addToken')}</button>
      <button className="plain" onClick={() => open({ type: 'add', tab: 'deck' })}><Import />{t('importDeck')}</button>
    </div>
  </div>
);

function addOne(s: Stack) {
  act(t('hCreate', { n: 1, name: faceOf(useGame.getState().game, s).name }), (g) => {
    const r = { ...B.copyRequest(g, s, 1), tapped: false };
    return B.create(g, r, B.planCreate(g, r, findToken));
  });
}

/** Treasures, Clues and the like: small, always in reach, one touch to sacrifice. */
export function Strip() {
  const g = useGame((s) => s.game);
  const chips = g.stacks.filter((s) => isResource(g, s));
  return (
    <footer className="strip">
      <div className="chips">
        {chips.map((s) => {
          const f = faceOf(g, s);
          return (
            <div key={s.id} className={s.tapped ? 'chip is-tapped' : 'chip'}>
              <button className="chip-main" onClick={() => open({ type: 'detail', id: s.id, n: s.count })} aria-label={`${f.name} ×${s.count}${s.tapped ? `, ${t('tapped')}` : ''}`}>
                <Glyph name={f.name} /><span>{f.name}{s.tapped && <small>{t('tapped')}</small>}{s.phased && <small>{t('phasedOut')}</small>}</span><b>{s.count}</b>
              </button>
              {g.defs[s.def].kind !== 'emblem' && <>
                <button onClick={() => leave(s, 1, 'sac')} aria-label={`${t('sacrifice')}: ${f.name}`} title={t('sacrifice')}><Minus /></button>
                <button onClick={() => addOne(s)} aria-label={`${t('create1')}: ${f.name}`}><Plus /></button>
              </>}
            </div>
          );
        })}
      </div>
      <Tally g={g} />
    </footer>
  );
}

function Tally({ g }: { g: Game }) {
  const rows: [string, number][] = [
    [t('creatures'), countOf(g, 'creature')],
    [t('created'), g.turn.created],
    [t('died'), g.turn.died],
    ...(g.turn.sacrificed ? [[t('sacrificed'), g.turn.sacrificed] as [string, number]] : []),
  ];
  return (
    <dl className="tally" aria-label={t('thisTurn')}>
      <div className="turn"><dt>{t('turn', { n: '' }).trim()}</dt><dd>{g.turn.n}</dd></div>
      {rows.map(([k, n]) => <div key={k}><dt>{k}</dt><dd>{n}</dd></div>)}
    </dl>
  );
}
