import { Ellipsis, Import, Minus, Plus, RotateCcw, RotateCw, Skull } from 'lucide-react';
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

/** How many of a stack attack; the rest stays behind and can be sent at somebody else. */
function Part({ s }: { s: Stack }) {
  const seat = useSeat(), all = B.attackPool(seat.game(), s);
  if (all < 2) return null;
  const set = (n: (now: Stack) => number) => seat.act(t('attack'), (g) => { const now = g.stacks.find((x) => x.id === s.id); return now ? B.setAttackers(g, s.id, n(now)).game : g; });
  return (
    <div className="part" role="group" aria-label={t('partOf', { n: s.count, m: all })}>
      <Hold onStep={() => set((x) => x.count - 1)} disabled={s.count <= 1} aria-label={t('fewer')}><Minus /></Hold>
      <button onClick={() => set((x) => (x.count > 1 ? 1 : all))} aria-label={t('partOf', { n: s.count, m: all })}><b>{s.count}</b><small>{t('ofAll', { m: all })}</small></button>
      <Hold onStep={() => set((x) => x.count + 1)} disabled={s.count >= all} aria-label={t('moreOf')}><Plus /></Hold>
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
  // Sending a part of the last stack splits it, and the cards should not shrink under the finger then.
  const phase = g.combat?.phase, marked = phase === 'declare' ? tiles.find((s) => s.id === last && s.atk !== null) : undefined;
  const spare = marked && marked.count > 1 && B.attackPool(g, marked) === marked.count ? 1 : 0;
  const grid = fitGrid(tiles.length + spare, size.w, size.h, { gap: space, minH: shared ? 88 : 118, allowRail: !shared && size.w > 560, notes: [...views.values()].some((v) => v.origin) });
  const clash = legendClash(g);

  const onCard = (s: Stack) => {
    if (phase === 'declare') {
      // A second look at a stack that already attacks brings up its number instead of calling it back.
      if (s.atk === g.combat!.target && last !== s.id) return seat.setUi({ last: s.id });
      if (s.atk === null && !canAttack(g, s)) return;
      const back = s.atk === g.combat!.target;
      const id = seat.actOn(t('attack'), (x) => B.toggleAttack(x, s.id, 'all'));
      seat.setUi({ last: back ? null : id });
    } else if (phase === 'fight' && s.atk !== null) seat.act(t('losses'), (x) => B.markLoss(x, s.id));
    else if (grid.rail) seat.open({ type: 'detail', id: s.id, n: s.count });
    else seat.setUi({ selected: selected === s.id ? null : s.id });
  };

  // The turn button covers a corner or the middle of the far edge. Room is given where it costs the least.
  const pad: CSSProperties = !gap || gap.bottom ? {} : gap.beside ? { [gap.side === 'left' ? 'marginLeft' : 'marginRight']: gap.w > 60 || gap.h > 60 ? gap.w + (gap.side === 'left' ? 4 : 10) : 34 } : { marginTop: gap.h };
  return (
    <div ref={ref} className={grid.scroll ? 'grid-wrap scrolls' : 'grid-wrap'} style={pad}>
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
                part={s === marked && <Part s={s} />}
                pinned={!!s.pin} legend={clash.has(faceOf(g, s).name)}
                leave={s.leave && t(s.leave === 'sac' ? 'leaveSac' : 'leaveExile')}
                doom={doom && t(doom === 'toughness' ? 'diesT' : 'diesD')}
                onDoom={() => leave(seat, s, 'all', 'die')}
                onCard={() => onCard(s)}
                onCount={phase === 'declare' ? undefined : () => seat.open({ type: 'count', id: s.id })}
                rail={grid.rail && <div className="rail"><Buttons s={s} scope={scopeOf(s, scope)} /></div>}
              />
            );
          })}
        </div>
      )}
    </div>
  );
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
