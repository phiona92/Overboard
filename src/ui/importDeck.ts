import * as B from '../domain/board.ts';
import type { TokenDef } from '../domain/types.ts';
import { effectsOf, slim, sourceTokens } from '../data/library.ts';
import { englishName, tokensOfCards } from '../data/scryfall.ts';
import { t } from '../i18n.ts';
import { setProfile, usePrefs } from '../store.ts';
import type { Bound } from './seat.tsx';

const BASICS = /^(snow-covered )?(plains|island|swamp|mountain|forest|wastes)$/i;
export interface Report { missing: string[]; fx: number; none: boolean }

/** Finds tokens and effects of the cards and keeps them as a deck. With an id, a deck that came in before is replaced. */
export async function importDeck(seat: Bound, all: string[], title: string, progress: (text: string) => void, known?: string): Promise<Report> {
  const names = all.filter((n) => !BASICS.test(n));
  progress(t('deckReading', { n: names.length }));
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
      progress(`${t('deckReading', { n: r.missing.length })} (${i + 1})`);
      const en = await englishName(n);
      if (!en) { missing.push(n); continue; }
      cards.push(en);
      if (!local(en)) (await tokensOfCards([en])).found.forEach((list, card) => put(card, list));
    }
  } catch { missing = open.filter((n) => !cards.includes(n)); }

  const fx = cards.flatMap(effectsOf);
  if (fx.length) seat.act(t('hFx'), (g) => {
    const add = fx.filter((p) => !g.effects.some((e) => e.name === p.name && e.kind === p.kind));
    return add.length ? { ...g, effects: [...g.effects, ...add.map((p) => ({ ...p, id: B.uid(), on: false, copies: 1 }))] } : g;
  });
  const list = [...by.values()].sort((a, b) => b.from.length - a.from.length);
  if (list.length || fx.length) {
    const deck = { id: known ?? B.uid(), name: title.trim() || cards[0] || t('deckNew'), tokens: list, cards };
    usePrefs.setState((s) => ({ decks: s.decks.some((d) => d.id === deck.id) ? s.decks.map((d) => (d.id === deck.id ? deck : d)) : [...s.decks, deck] }));
    setProfile(seat.i, { deck: deck.id });
  }
  return { missing, fx: new Set(fx.map((p) => p.name)).size, none: !list.length };
}
