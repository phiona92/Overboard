import { Moon, Sun } from 'lucide-react';
import { useRef } from 'react';
import type { Place } from '../domain/seats.ts';
import { t } from '../i18n.ts';
import { useTable } from '../store.ts';
import { seatName } from './seat.tsx';
import { requestEndTurn } from './turns.ts';

/** Takes the shorter way round instead of spinning back through zero. */
function useTurned(angle: number): number {
  const now = useRef(angle);
  now.current += ((((angle - now.current) % 360) + 540) % 360) - 180;
  return now.current;
}

/** Points at whoever has the turn. One touch hands it on. */
export function Hub({ at, places }: { at: { x: number; y: number; angle: number }; places: Place[] }) {
  const table = useTable((s) => s.table);
  const drop = useTurned(at.angle), text = useTurned(places[table.active]?.r ?? 0);
  return (
    <button className="hub" style={{ left: at.x, top: at.y }} onClick={requestEndTurn} aria-label={t('hubLabel', { n: table.turn, name: seatName(table, table.active) })}>
      <i style={{ transform: `rotate(${drop + 45}deg)` }} />
      <span style={{ transform: `rotate(${text}deg)` }}>{table.on.day && table.day && (table.day === 'day' ? <Sun /> : <Moon />)}<b>{t('turn', { n: table.turn })}</b>{t('endShort')}</span>
    </button>
  );
}
