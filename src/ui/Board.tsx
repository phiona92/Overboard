import { Ellipsis, Import, Minus, Plus, RotateCcw, RotateCw, Skull } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';
import type { CSSProperties } from 'react';
import * as B from '../domain/board.ts';
import { fitGrid } from '../domain/layout.ts';
import type { HubGap } from '../domain/seats.ts';
import { toView } from '../domain/share.ts';
import { canAttack, doomed, faceOf, isResource, legendClash } from '../domain/tokens.ts';
import type { Stack } from '../domain/types.ts';
import { t } from '../i18n.ts';
import type { Scope } from '../store.ts';
import { cycleScope, leave, minusOne, plusOne, scopeOf, tap } from './actions.ts';
import { useSize } from './controls.tsx';
import { Hold } from './hold.tsx';
import { useGame, useRivals, useSeat, useSeatUi, useShared } from './seat.tsx';
import { Tile } from './Tile.tsx';

export function Buttons({ s, scope, all }: { s: Stack; scope: Scope; /** With the way to the graveyard, where there is room for it. */ all?: boolean }) {
  const seat = useSeat();
  const n = scope === 'all' ? s.count : scope;
  return (
    <>
      <button className="scope" disabled={s.count === 1} onClick={() => cycleScope(seat, s, scope)} aria-label={t('scopeHint', { n })}>{scope === 'all' ? t('all') : scope}</button>
      <button onClick={() => tap(seat, s, scope)} aria-label={t(s.tapped ? 'untap' : 'tap')}>{s.tapped ? <RotateCcw /> : <RotateCw />}<span>{t(s.tapped ? 'untap' : 'tap')}</span></button>
      <button onClick={() => plusOne(seat, s, scope)}><b>+1</b></button>
      <button onClick={() => minusOne(seat, s, scope)}><b>−1</b></button>
      {all && <button onClick={() => leave(seat, s, scope, 'die')}><Skull /><span>{t('dies')}</span></button>}
      <button onClick={() => seat.open({ type: 'detail', id: s.id, n })} aria-label={t('more')}><Ellipsis /><span>{t('more')}</span></button>
    </>
  );
}

const QUICK = [1, 5, 10, 20, 50, 100];

/**
 * The number on a card, opened up: how many of the stack attack. The rest stays behind and can be sent at somebody else.
 * It lies above the whole seat, because it is wider than a small card and must not be cut off where the board scrolls.
 */
function Part({ id, gap }: { id: string; gap: HubGap | null }) {
  const seat = useSeat(), box = useRef<HTMLDivElement>(null);
  const now = B.attackers(useGame(), id);
  useLayoutEffect(() => {
    const el = box.current, mat = el?.offsetParent as HTMLElement | null, from = mat?.querySelector<HTMLElement>('.tile.is-open .count');
    if (!el || !mat || !from) return;
    // Offsets, unlike rectangles on the screen, do not care which way the seat is turned.
    const place = () => {
      let x = 0, y = 0;
      for (let e: HTMLElement | null = from; e && e !== mat; e = e.offsetParent as HTMLElement | null) { x += e.offsetLeft; y += e.offsetTop; }
      y -= mat.querySelector('.grid-wrap')?.scrollTop ?? 0;
      const w = el.offsetWidth, h = el.offsetHeight;
      x = Math.max(6, Math.min(x, mat.clientWidth - w - 6));
      const hit = gap && !gap.bottom && (gap.side === 'left' ? x < gap.w : gap.side === 'right' ? x + w > mat.clientWidth - gap.w : Math.abs(x + w / 2 - mat.clientWidth / 2) < (w + gap.w) / 2);
      y = Math.max(hit ? gap.h : 6, Math.min(y, mat.clientHeight - h - 6));
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
    };
    place();
    const o = new ResizeObserver(place), wrap = mat.querySelector('.grid-wrap');
    o.observe(mat);
    if (wrap) { o.observe(wrap); wrap.addEventListener('scroll', place); }
    return () => { o.disconnect(); wrap?.removeEventListener('scroll', place); };
  });
  if (!now) return null;
  const { n, all, stack } = now, half = Math.floor(all / 2);
  // Quick changes form one step of undo.
  const set = (to: (n: number) => number, then?: 'close') => {
    const next = seat.actOn(t('attack'), (g) => { const x = B.attackers(g, id); return x ? B.setAttackers(g, id, to(x.n)) : { game: g, id }; }, { streak: `attackers ${stack.def}` });
    seat.setUi({ last: then ? null : next || id });
  };
  const quick = QUICK.filter((x) => x < all && x !== half).slice(-3);
  return (
    <div ref={box} className="part" role="group" aria-label={t('partOf', { n, m: all })}>
      <div>
        <Hold onStep={() => set((x) => x - 1)} disabled={n <= 0} aria-label={t('fewer')}><Minus /></Hold>
        <button className="now" onClick={() => seat.setUi({ last: null })} aria-label={`${t('partOf', { n, m: all })}. ${t('close')}`}><b>{n}</b><small>{t('ofAll', { m: all })}</small></button>
        <Hold onStep={() => set((x) => x + 1)} disabled={n >= all} aria-label={t('moreOf')}><Plus /></Hold>
      </div>
      {/* A number picked here is a full answer; plus and minus are not, so they leave the choice open. */}
      <div className="quick">
        {quick.map((x) => <button key={x} aria-pressed={n === x} onClick={() => set(() => x, 'close')}>{x}</button>)}
        {half > 1 && <button aria-pressed={n === half} onClick={() => set(() => half, 'close')} aria-label={`${t('half')}: ${half}`}>{t('half')}</button>}
        <button aria-pressed={n === all} onClick={() => set(() => all, 'close')}>{t('all')}</button>
      </div>
    </div>
  );
}

export function Board({ gap }: { gap: HubGap | null }) {
  const seat = useSeat(), g = useGame(), shared = useShared(), rivals = useRivals();
  const { scope, selected, last } = useSeatUi();
  const [ref, size] = useSize<HTMLDivElement>();
  const tiles = g.stacks.filter((s) => !isResource(g, s));
  const views = new Map(tiles.map((s) => [s.id, toView(g, s.id)]));
  const space = size.w > 900 ? 18 : shared ? 14 : 18;
  const phase = g.combat?.phase, part = phase === 'declare' && last ? B.attackers(g, last) : null;
  // Sending a part splits the stack, and the cards should not shrink under the finger then.
  const spare = part && (part.n === 0 || part.n === part.all) ? 1 : 0;
  const grid = fitGrid(tiles.length + spare, size.w, size.h, { gap: space, minH: shared ? 88 : 118, allowRail: !shared && size.w > 560, notes: [...views.values()].some((v) => v.origin) });
  const clash = legendClash(g);

  const onCard = (s: Stack) => {
    if (phase === 'declare') {
      seat.setUi({ last: null });
      if (s.atk !== null || canAttack(g, s)) seat.act(t('attack'), (x) => B.toggleAttack(x, s.id, 'all').game);
    } else if (phase === 'fight' && s.atk !== null) seat.act(t('losses'), (x) => B.markLoss(x, s.id));
    else if (grid.rail) seat.open({ type: 'detail', id: s.id, n: s.count });
    else seat.setUi({ selected: selected === s.id ? null : s.id });
  };

  // The turn button covers a corner or the middle of the far edge. Room is given where it costs the least.
  const pad: CSSProperties = !gap || gap.bottom ? {} : gap.beside ? { [gap.side === 'left' ? 'marginLeft' : 'marginRight']: gap.w > 60 || gap.h > 60 ? gap.w + (gap.side === 'left' ? 4 : 10) : 34 } : { marginTop: gap.h };
  /** In combat the number is about attackers, where there is a choice. */
  const onCount = (s: Stack) => {
    if (phase !== 'declare') return () => seat.open({ type: 'count', id: s.id });
    const x = B.attackers(g, s.id);
    return x && x.all > 1 ? () => seat.setUi({ last: part?.stack.id === x.stack.id ? null : x.stack.id }) : undefined;
  };
  return <>
    <div ref={ref} onClick={(e) => { if (part && !(e.target as Element).closest('.tile')) seat.setUi({ last: null }); }} className={grid.scroll ? 'grid-wrap scrolls' : 'grid-wrap'} style={pad}>
      {tiles.length === 0 ? <Empty /> : (
        <div className="grid" style={{ gridTemplateColumns: `repeat(${grid.cols}, auto)`, gap: space }}>
          {tiles.map((s) => {
            const doom = doomed(g, s);
            return (
              <Tile
                key={s.id} v={views.get(s.id)!} height={grid.cardH} foot={grid.foot}
                selected={!grid.rail && !phase && selected === s.id}
                ready={phase === 'declare' && s.atk === null && canAttack(g, s)}
                attack={s.atk === null ? null : rivals.find((r) => r.id === s.atk)?.name ?? ''}
                losses={g.combat?.losses[s.id]}
                choosing={phase === 'declare'} open={s === part?.stack}
                pinned={!!s.pin} legend={clash.has(faceOf(g, s).name)}
                leave={s.leave && t(s.leave === 'sac' ? 'leaveSac' : 'leaveExile')}
                doom={doom && t(doom === 'toughness' ? 'diesT' : 'diesD')}
                onDoom={() => leave(seat, s, 'all', 'die')}
                onCard={() => onCard(s)}
                onCount={onCount(s)}
                rail={grid.rail && <div className="rail"><Buttons s={s} scope={scopeOf(s, scope)} /></div>}
              />
            );
          })}
        </div>
      )}
    </div>
    {part && <Part id={part.stack.id} gap={gap} />}
  </>;
}

function Empty() {
  const seat = useSeat(), shared = useShared();
  return (
    <div className="empty">
      {!shared && <><h1>Overboard</h1><p className="slogan">When your board gets out of hand.</p><p>{t('emptyText')}</p></>}
      <div>
        <button className="primary" onClick={() => seat.open({ type: 'add' })}><Plus />{t('addToken')}</button>
        <button className="plain" onClick={() => seat.open({ type: 'add', tab: 'deck' })}><Import />{t('importDeck')}</button>
      </div>
      {!shared && <button className="plain quiet" onClick={() => seat.open({ type: 'setup' })}>{t('setupHint')}</button>}
    </div>
  );
}
