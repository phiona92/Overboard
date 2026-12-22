import type { Face, TokenDef } from '../domain/types.ts';
import { faceKey } from '../domain/tokens.ts';

/** Built-in tokens for the first start without a connection, in our own words. The Scryfall index replaces them. */
const rows: [string, string, string | null, string, string][] = [
  ['Treasure', 'Artifact — Treasure', null, '', 'Tap and sacrifice it for one mana of any colour.'],
  ['Food', 'Artifact — Food', null, '', 'Pay 2, tap and sacrifice it for 3 life.'],
  ['Clue', 'Artifact — Clue', null, '', 'Pay 2 and sacrifice it for a card.'],
  ['Blood', 'Artifact — Blood', null, '', 'Pay 1, discard a card, tap and sacrifice it for a new card.'],
  ['Map', 'Artifact — Map', null, '', 'Pay 1, tap and sacrifice it: one of your creatures explores (sorcery timing).'],
  ['Powerstone', 'Artifact — Powerstone', null, '', 'Tap for one colourless mana, not for casting nonartifact spells.'],
  ['Pest', 'Creature — Pest', '1/1', 'BG', '1 life for you when it dies.'],
  ['Fractal', 'Creature — Fractal', '0/0', 'GU', ''],
  ['Soldier', 'Creature — Soldier', '1/1', 'W', ''],
  ['Human Soldier', 'Creature — Human Soldier', '1/1', 'W', ''],
  ['Knight', 'Creature — Knight', '2/2', 'W', 'Vigilance'],
  ['Spirit', 'Creature — Spirit', '1/1', 'W', 'Flying'],
  ['Cat', 'Creature — Cat', '1/1', 'W', ''],
  ['Angel', 'Creature — Angel', '4/4', 'W', 'Flying, vigilance'],
  ['Bird', 'Creature — Bird', '1/1', 'U', 'Flying'],
  ['Thopter', 'Artifact Creature — Thopter', '1/1', '', 'Flying'],
  ['Zombie', 'Creature — Zombie', '2/2', 'B', ''],
  ['Vampire', 'Creature — Vampire', '1/1', 'B', 'Lifelink'],
  ['Rat', 'Creature — Rat', '1/1', 'B', 'It cannot block.'],
  ['Goblin', 'Creature — Goblin', '1/1', 'R', ''],
  ['Dragon', 'Creature — Dragon', '5/5', 'R', 'Flying'],
  ['Elemental', 'Creature — Elemental', '1/1', 'R', ''],
  ['Elf Warrior', 'Creature — Elf Warrior', '1/1', 'G', ''],
  ['Saproling', 'Creature — Saproling', '1/1', 'G', ''],
  ['Squirrel', 'Creature — Squirrel', '1/1', 'G', ''],
  ['Insect', 'Creature — Insect', '1/1', 'G', ''],
  ['Wolf', 'Creature — Wolf', '2/2', 'G', ''],
  ['Beast', 'Creature — Beast', '3/3', 'G', ''],
  ['Plant', 'Creature — Plant', '0/1', 'G', ''],
  ['Construct', 'Artifact Creature — Construct', '0/0', '', 'This token gets +1/+1 for each artifact you control.'],
  ['Servo', 'Artifact Creature — Servo', '1/1', '', ''],
  ['Myr', 'Artifact Creature — Myr', '1/1', '', ''],
  ['Mutagen', 'Artifact — Mutagen', null, '', 'Pay 1, tap and sacrifice it for a +1/+1 counter on a creature (sorcery timing).'],
  ['Frog', 'Creature — Frog', '1/1', 'G', ''],
  ['Illusion', 'Artifact Creature — Illusion', '3/3', '', ''],
  ['Cat', 'Creature — Cat', '2/2', 'G', 'Haste'],
  ['Dog', 'Creature — Dog', '3/1', 'G', 'Vigilance'],
  ['Eldrazi Spawn', 'Creature — Eldrazi Spawn', '0/1', '', 'Sacrifice it for one colourless mana.'],
];

export const seed: TokenDef[] = rows.map(([name, type, pt, colors, text]) => {
  const [p, t] = pt?.split('/') ?? [null, null];
  const faces: Face[] = [{ name, type, p, t, text, colors: [...colors] }];
  return { key: faceKey(faces), kind: 'token', faces, prints: [], oids: [] };
});

/** "Cat 2/2" → the built-in with that name and size; a bare name takes the first. */
export function seedToken(spec: string): TokenDef | null {
  const [, name, p, t] = /^(.*?)(?: (\d+)\/(\d+))?$/.exec(spec)!;
  return seed.find((d) => d.faces[0].name === name && (!p || (d.faces[0].p === p && d.faces[0].t === t))) ?? null;
}
