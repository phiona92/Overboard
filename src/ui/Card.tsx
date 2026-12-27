import { useEffect, useState } from 'react';
import { imageUrl } from '../domain/tokens.ts';
import type { CopyChange, Face, Print } from '../domain/types.ts';
import { originLabel } from '../i18n.ts';
import { faceName, typeLine } from '../names.ts';

/** A little landscape in the card's colour, different for every name but always the same for one. */
function Scene({ name }: { name: string }) {
  let seed = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const next = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const sun = { x: 18 + next() * 64, y: 14 + next() * 16, r: 6 + next() * 6 };
  const ridges = [0, 1, 2].map((k) => {
    const top = 34 + k * 9;
    const points = Array.from({ length: 6 }, (_, i) => `${i * 20},${(top + (next() - 0.5) * 17).toFixed(1)}`);
    return `M0,62 L${points.join(' L')} L100,62 Z`;
  });
  return (
    <svg viewBox="0 0 100 60" preserveAspectRatio="xMidYMid slice">
      <circle cx={sun.x} cy={sun.y} r={sun.r} fill="#fff" opacity=".75" />
      {ridges.map((d, k) => <path key={k} d={d} fill="var(--a)" stroke="#14191b" strokeOpacity=".16" strokeWidth=".5" style={{ filter: `brightness(${1.08 - k * 0.2})` }} />)}
    </svg>
  );
}

/** The whole card image, or a drawn stand-in while there is none (offline, custom, built-in). */
export function CardArt({ img, name, type, text, colors, lazy }: { img: string | null; name: string; type: string; text: string; colors: string[]; lazy?: boolean }) {
  const [broken, setBroken] = useState<string[]>([]);
  const [tries, setTries] = useState(0);
  // A dropped request should not leave the stand-in there for the rest of the game.
  useEffect(() => {
    if (!broken.length || tries >= 5) return;
    const id = setTimeout(() => { setTries(tries + 1); setBroken([]); }, 3000 * 2 ** tries);
    return () => clearTimeout(id);
  }, [broken, tries]);
  // Offline, the size used last time may be cached while the one wanted now is not.
  const other = img?.includes('/display/') ? img.replace('/display/', '/grid/') : img?.replace('/grid/', '/display/');
  const src = [img, other].find((u) => u && !broken.includes(u));
  if (src) {
    return <img className="art" src={src} alt={name} crossOrigin="anonymous" draggable={false} loading={lazy ? 'lazy' : undefined} onError={() => setBroken((b) => [...b, src])} />;
  }
  const tone = colors.length === 0 ? 'C' : colors.length > 1 ? 'M' : colors[0];
  return (
    <span className="art drawn" data-tone={tone} role="img" aria-label={name}>
      <b>{name}</b>
      <span className="drawn-art" aria-hidden><Scene name={name} /></span>
      <em>{typeLine(type)}</em>
      <span className="drawn-text">{text}</span>
    </span>
  );
}

export const FaceArt = ({ face, print, index = 0, size = 'grid', lazy }: { face: Face; print?: Print | null; index?: number; size?: 'thumb' | 'grid' | 'display'; lazy?: boolean }) => (
  <CardArt img={print ? imageUrl(print, index, size) : null} name={faceName(face)} type={face.type} text={face.text} colors={face.colors} lazy={lazy} />
);

export const Pips = ({ colors }: { colors: string[] }) => (
  <span className="pips" aria-label={colors.join('') || 'colorless'}>
    {(colors.length ? colors : ['C']).map((c) => <i key={c} data-tone={c} />)}
  </span>
);

/** The type line as it applies now, with what sets this object apart from the printed card. */
export function Origin({ type, copy, change, base }: { type: string; copy: boolean; change?: CopyChange; base: { p: number; t: number } | null }) {
  const label = originLabel(copy, change, base && [base.p, base.t]);
  return <p className="origin">{label && <strong>{label}</strong>}{typeLine(type)}</p>;
}
