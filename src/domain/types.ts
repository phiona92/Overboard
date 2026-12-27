export interface Face {
  name: string;
  /** Type line without the "Token" supertype, e.g. "Creature — Pest". */
  type: string;
  p: string | null;
  t: string | null;
  text: string;
  colors: string[];
  loyalty?: string;
  /** Name on the German printing, for copies of cards. */
  de?: string;
}

export interface Print {
  /** Scryfall card id; image URLs are derived from it. */
  id: string;
  set: string;
  cn: string;
  artist: string;
  /** Face 0 of the definition is printed on the back of this physical card. */
  back?: boolean;
  /** Frame from before 2015, whose P/T box sits further left and lower. */
  old?: boolean;
}

/** How a copy differs from its original: "except it isn't legendary and it's a Zombie in addition". */
export interface CopyChange { nonlegendary?: boolean; addTypes?: string; color?: string }

export interface TokenDef {
  key: string;
  kind: 'token' | 'emblem' | 'card' | 'custom';
  /** Two faces only if the object really transforms (e.g. Incubator). */
  faces: Face[];
  prints: Print[];
  /** Scryfall oracle ids, used to look up further prints. */
  oids: string[];
  /** Set on copies that differ from the printed card. */
  change?: CopyChange;
}

export type Leave = 'exile' | 'sac';

/** A pile of tokens in an identical state. */
export interface Stack {
  id: string;
  def: string;
  print: Print | null;
  face: number;
  count: number;
  tapped: boolean;
  /** Has not been under your control since your turn began. Haste is evaluated separately. */
  sick: boolean;
  /** Overrides printed base P/T (layer 7b). */
  base: { p: number; t: number } | null;
  counters: Record<string, number>;
  /** Until end of turn. */
  tp: number;
  tt: number;
  tkw: string[];
  /** Permanently granted keywords. */
  kw: string[];
  dmg: number;
  /** Number of the attacked player: the seat, or the opponent when only one player uses the app. */
  atk: number | null;
  /** What happens at the next end step. */
  leave: Leave | null;
  /** Crewed or animated until end of turn. */
  animated: boolean;
  phased: boolean;
  /** Stacks with different pins never merge. */
  pin: string | null;
}

export interface Filter {
  type?: 'creature' | 'artifact' | 'enchantment';
  sub?: string[];
  color?: string;
  counter?: string;
}

export interface Effect {
  id: string;
  name: string;
  on: boolean;
  copies: number;
  /**
   * token: changes how many tokens are created
   * counter: changes how many counters are placed
   * anthem: static P/T and keyword bonus
   * extra: creates further tokens alongside
   * trio: Academy Manufactor
   * swap: creates a different token instead, e.g. Divine Visitation
   * etb: Cathars' Crusade
   */
  kind: 'token' | 'counter' | 'anthem' | 'extra' | 'trio' | 'swap' | 'etb';
  op?: 'x' | '+';
  n?: number;
  filter: Filter;
  p?: number;
  t?: number;
  kw?: string[];
  /** For "extra" and "swap": token name, optionally with P/T, and whether it is one per event or one per token. */
  extra?: { name: string; per: 'event' | 'token' };
}

export interface Combat {
  phase: 'declare' | 'fight';
  target: number;
  losses: Record<string, number>;
  /** Tells the damage of several combats in one turn apart. */
  id?: string;
}

export interface TurnStats {
  n: number;
  created: number;
  died: number;
  sacrificed: number;
}

/** Permanents on the paper side of the table that token text may count. */
export interface Offboard {
  creature: number;
  artifact: number;
}

export interface Game {
  defs: Record<string, TokenDef>;
  stacks: Stack[];
  effects: Effect[];
  turn: TurnStats;
  combat: Combat | null;
  offboard: Offboard;
}

export const PLUS = '+1/+1';
export const MINUS = '-1/-1';
