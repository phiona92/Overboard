import { ChevronDown, Hourglass, Skull, Swords } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import type { TileView } from '../domain/share.ts';
import { PLUS } from '../domain/types.ts';
import { counterLabel, kwLabel, originLabel, t } from '../i18n.ts';
import { cardName } from '../names.ts';
import { CardArt } from './Card.tsx';

interface Props {
  v: TileView;
  height: number;
  /** Room under the card for the note; the same for all tiles, so rows stay aligned. */
  foot?: number;
  rail?: ReactNode;
  /** Attackers are being chosen, so the number opens that choice. */
  choosing?: boolean;
  /** That choice is open. */
  open?: boolean;
  selected?: boolean;
  /** Highlighted as a possible attacker. */
  ready?: boolean;
  attack?: string | null;
  losses?: number;
  pinned?: boolean;
  legend?: boolean;
  leave?: string | null;
  doom?: string | null;
  onCard?: () => void;
  onCount?: () => void;
  onDoom?: () => void;
}

export function Tile({ v, height, foot = 0, rail, choosing, open, selected, ready, attack, losses, pinned, legend, leave, doom, onCard, onCount, onDoom }: Props) {
  const cls = ['tile', v.tapped && 'is-tapped', v.phased && 'is-phased', selected && 'is-selected', ready && 'is-ready', attack != null && 'is-attacking', open && 'is-open', rail && 'has-rail'].filter(Boolean).join(' ');
  const name = v.de ?? cardName(v.name);
  const label = [name, v.origin && originLabel(v.origin.copy, v.origin.change, v.origin.base), `×${v.count}`, v.pt && `${v.pt[0]}/${v.pt[1]}`, v.tapped && t('tapped'), v.sick && t('sick'), v.phased && t('phasedOut')].filter(Boolean).join(', ');
  const origin = v.origin && originLabel(v.origin.copy, v.origin.change, v.origin.base);
  const Card = onCard ? 'button' : 'div';
  return (
    <article className={cls} style={{ '--h': `${Math.floor(height)}px`, '--foot': `${foot}px` } as CSSProperties} aria-label={label}>
      <div className="stand">
        <div className="cell">
          <Card className="pile" onClick={onCard} aria-label={onCard ? label : undefined} data-depth={Math.min(3, v.count)}>
            <CardArt img={height > 420 ? v.img?.replace('/grid/', '/display/') ?? null : v.img} name={name} type={v.type} text={v.text} colors={v.colors} />
          </Card>
          {onCount ? <button className="count" onClick={onCount} aria-expanded={choosing ? !!open : undefined} aria-label={`${t(choosing ? 'setAttackers' : 'setCount')}: ${v.count}`}>×{v.count}{choosing && <ChevronDown />}</button> : <span className="count">×{v.count}</span>}
          <div className="marks">
            {v.counters.map(([k, n]) => (
              <span key={k} className={k === PLUS ? 'die plus' : k === '-1/-1' ? 'die minus' : 'die named'} title={`${counterLabel(k)}: ${n}`}>
                {k === PLUS ? `+${n}` : k === '-1/-1' ? `−${n}` : `${counterLabel(k)}${n > 1 ? ` ${n}` : ''}`}
              </span>
            ))}
            {v.kw.map((k) => <span key={k} className="kw">{kwLabel(k)}</span>)}
            {v.dmg > 0 && <span className="kw hurt">{t('dmgN', { n: v.dmg })}</span>}
            {leave && <span className="kw">{leave}</span>}
            {pinned && <span className="kw">{t('pinned')}</span>}
            {legend && <span className="kw hurt">{t('legendRule')}</span>}
            {v.phased && <span className="kw">{t('phasedOut')}</span>}
          </div>
          {v.sick && <span className="sick" title={t('sick')}><Hourglass /></span>}
          {v.pt && <span className={v.old ? 'pt old' : 'pt'}><b data-mod={v.mod[0]}>{v.pt[0]}</b><i aria-hidden /><b data-mod={v.mod[1]}>{v.pt[1]}</b></span>}
          {attack != null && <span className="atk"><Swords />{attack}</span>}
          {!!losses && <span className="loss"><Skull />{losses}</span>}
          {doom && <button className="doom" onClick={onDoom}><Skull />{t('dies')}<small>{doom}</small></button>}
        </div>
        {foot > 0 && <p className="caption">{origin}</p>}
      </div>
      {rail}
    </article>
  );
}
