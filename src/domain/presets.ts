import type { Effect } from './types.ts';

export type Preset = Omit<Effect, 'id' | 'on' | 'copies'>;

const times = (name: string, filter: Preset['filter'] = {}, n = 2): Preset => ({ name, kind: 'token', op: 'x', n, filter });
const counters = (name: string, op: 'x' | '+', filter: Preset['filter'], n = op === 'x' ? 2 : 1): Preset => ({ name, kind: 'counter', op, n, filter });
const plusTo = (type?: 'creature'): Preset['filter'] => ({ ...(type ? { type } : {}), counter: '+1/+1' });
const extra = (name: string, token: string, filter: Preset['filter'] = {}, per: 'event' | 'token' = 'event'): Preset => ({ name, kind: 'extra', filter, extra: { name: token, per } });
const swap = (name: string, token: string, filter: Preset['filter'] = {}): Preset => ({ name, kind: 'swap', filter, extra: { name: token, per: 'token' } });

/** Checked against Oracle text. A card that does two things has two entries. */
export const PRESETS: Preset[] = [
  times('Doubling Season'),
  counters('Doubling Season', 'x', {}),
  times('Parallel Lives'),
  times('Anointed Procession'),
  times('Mondrak, Glory Dominus'),
  times('Adrix and Nev, Twincasters'),
  times('Exalted Sunborn'),
  times('Elspeth, Storm Slayer'),
  times('Bard, King of Dale'),
  times('Selesnya Loft Gardens'),
  times('Kaya, Geist Hunter'),
  times('Primal Vigor'),
  counters('Primal Vigor', 'x', plusTo('creature')),
  times('Ojer Taq, Deepest Foundation', { type: 'creature' }, 3),

  { name: 'Academy Manufactor', kind: 'trio', filter: {} },
  extra('Chatterfang, Squirrel General', 'Squirrel', {}, 'token'),
  extra('Bilbo, Fellow Conspirator', 'Treasure', { sub: ['Food'] }, 'token'),
  extra('Peregrin Took', 'Food'),
  extra('Tippy-Toe, Terrific Partner', 'Food'),
  extra('Case of the Pilfered Proof', 'Clue'),
  extra('Donatello, the Brains', 'Mutagen'),
  extra('Quina, Qu Gourmet', 'Frog 1/1'),
  extra('Queen Allenal of Ruadach', 'Soldier 1/1', { type: 'creature' }),
  extra('Worldwalker Helm', 'Map', { type: 'artifact' }),
  extra('Stridehangar Automaton', 'Thopter 1/1', { type: 'artifact' }),
  { name: 'Xorn', kind: 'token', op: '+', n: 1, filter: { sub: ['Treasure'] } },
  { name: 'Jolene, the Plunder Queen', kind: 'token', op: '+', n: 1, filter: { sub: ['Treasure'] } },

  swap('Divine Visitation', 'Angel 4/4', { type: 'creature' }),
  swap('Holo-Engineer', 'Illusion 3/3'),
  swap('Draconic Visitor', 'Dragon 5/5', { type: 'artifact' }),
  swap("Jinnie Fay, Jetmir's Second", 'Cat 2/2'),
  swap("Jinnie Fay, Jetmir's Second", 'Dog 3/1'),
  swap('Flitwing, Lyev Detective', 'Clue'),

  counters('Hardened Scales', '+', plusTo('creature')),
  counters('Conclave Mentor', '+', plusTo('creature')),
  counters('Michelangelo, Weirdness to 11', '+', plusTo('creature')),
  counters('Yoshimaru, Beloved Companion', '+', plusTo('creature')),
  counters('Benevolent Hydra', '+', plusTo('creature')),
  counters('Caradora, Heart of Alacria', '+', plusTo('creature')),
  counters('High Score', '+', plusTo('creature')),
  counters('Ozolith, the Shattered Spire', '+', plusTo()),
  counters('Kami of Whispered Hopes', '+', plusTo()),
  counters('Solid Ground', '+', plusTo()),
  counters('Mauhúr, Uruk-hai Captain', '+', { ...plusTo('creature'), sub: ['Army', 'Goblin', 'Orc'] }),
  counters('Branching Evolution', 'x', plusTo('creature')),
  counters('Corpsejack Menace', 'x', plusTo('creature')),
  counters('The Earth Crystal', 'x', plusTo('creature')),
  counters('Shang-Chi, Martial Mentor', 'x', plusTo('creature')),
  counters('Vorinclex, Monstrous Raider', 'x', {}),
  counters("Innkeeper's Talent", 'x', {}),
  counters('Loading Zone', 'x', { type: 'creature' }),
  counters('Winding Constrictor', '+', {}),
  counters('Pir, Imaginative Rascal', '+', {}),
  counters('Doc Samson, Super Psychiatrist', '+', {}),
  counters("Lae'zel, Vlaakith's Champion", '+', { type: 'creature' }),
  counters('Vizier of Remedies', '+', { type: 'creature', counter: '-1/-1' }, -1),
  { name: "Cathars' Crusade", kind: 'etb', filter: { type: 'creature' } },
];

const front = (s: string) => s.split(' // ')[0].toLowerCase();
export const presetsFor = (name: string): Preset[] => PRESETS.filter((p) => front(p.name) === front(name));
