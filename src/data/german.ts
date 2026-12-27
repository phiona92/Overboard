/** German names, gathered from the German printings on Scryfall. Tokens themselves only exist in English there. */
export interface German { updated: string; /** Subtype → German. */ types: Record<string, string>; /** Card name → German, for cards that make tokens or have an effect. */ names: Record<string, string> }

/** Subtypes that hardly any German type line covers, because they only occur on tokens. Worded as in the German rules texts that create them. */
export const EXTRA_TYPES: Record<string, string> = {
  Map: 'Lageplan', Germ: 'Keim', Army: 'Armee', Blood: 'Blut', Servo: 'Servo', Hero: 'Held', Villain: 'Schurke', Tentacle: 'Tentakel', Shard: 'Splitter',
  Sculpture: 'Skulptur', Balloon: 'Ballon', Spy: 'Spion',
  Spawn: 'Ausgeburt', Scion: 'Brut', Mite: 'Milbe', Inkling: 'Tintling', Gold: 'Gold', Powerstone: 'Kraftstein', Junk: 'Altmetall', Lander: 'Lander', Mutagen: 'Mutagen', Incubator: 'Inkubator',
  Snail: 'Gehäuseschnecke', Weird: 'Seltsamkeit', Sand: 'Sand', Varmint: 'Ungeziefer', Graveborn: 'Leiche', Reflection: 'Reflexion', Heartwood: 'Kernholz', Manticore: 'Mantikor', Serf: 'Leibeigener',
  Nomad: 'Nomade', Spacecraft: 'Raumschiff', Planet: 'Planet', Officer: 'Offizier', Sorcerer: 'Zauberer', Automaton: 'Automat', Hamster: 'Hamster', Possum: 'Opossum', Employee: 'Angestellter', Performer: 'Künstler',
};
/** Other German words players may type for a type. */
export const ALSO: Record<string, string> = { Snake: 'Schlange', Ooze: 'Schleim', Pest: 'Pest Plage', Clue: 'Clue Spur', Food: 'Essen Nahrung', Junk: 'Schrott Müll', Drake: 'Drake', Sliver: 'Sliver', Ape: 'Affe', Elk: 'Elch', Map: 'Karte', Snail: 'Schnecke', Worm: 'Wurm' };
/** The commonest ones, so that German works before the full list has loaded. */
const BASIC_TYPES: Record<string, string> = {
  ...EXTRA_TYPES, Treasure: 'Schatz', Food: 'Speise', Clue: 'Hinweis', Pest: 'Schädling', Fractal: 'Fraktalwesen', Soldier: 'Soldat', Human: 'Mensch', Knight: 'Ritter', Spirit: 'Geist',
  Cat: 'Katze', Angel: 'Engel', Bird: 'Vogel', Thopter: 'Thopter', Zombie: 'Zombie', Vampire: 'Vampir', Rat: 'Ratte', Goblin: 'Goblin', Dragon: 'Drache', Elemental: 'Elementarwesen',
  Elf: 'Elf', Warrior: 'Krieger', Saproling: 'Saproling', Squirrel: 'Eichhörnchen', Insect: 'Insekt', Wolf: 'Wolf', Beast: 'Bestie', Plant: 'Pflanze', Construct: 'Konstrukt', Myr: 'Myr',
  Frog: 'Frosch', Illusion: 'Illusion', Dog: 'Hund',
};
export const BASIC: German = { updated: '', types: BASIC_TYPES, names: {} };

const CARD_TYPES: Record<string, string> = {
  Artifact: 'Artefakt', Creature: 'Kreatur', Enchantment: 'Verzauberung', Land: 'Land', Planeswalker: 'Planeswalker', Battle: 'Schlacht', Legendary: 'Legendär', Basic: 'Standard', Snow: 'Verschneit', Emblem: 'Emblem',
};

interface Printed { name: string; type_line?: string; printed_name?: string; printed_type_line?: string }
export interface GermanCard extends Printed { lang?: string; card_faces?: Printed[] }

const subtypes = (line: string) => line.split(/\s+[—–-]\s+/)[1] ?? '';

/** Learns the subtypes word by word from cards whose type line is known in both languages; the majority decides. */
export class GermanBuilder {
  private votes = new Map<string, Map<string, number>>();
  readonly names: Record<string, string> = {};

  add(c: GermanCard) {
    if (c.lang !== 'de') return;
    const faces: Printed[] = c.card_faces?.length ? c.card_faces : [c];
    const local = faces.map((f) => f.printed_name);
    if (local.every(Boolean)) this.names[c.name] = local.join(' // ');
    for (const f of faces) {
      const en = subtypes(f.type_line ?? '').split(/\s+/).filter(Boolean);
      const line = subtypes(f.printed_type_line ?? '');
      const commas = line.split(',').map((w) => w.trim()).filter(Boolean);
      const de = commas.length === 1 && en.length > 1 ? commas[0].split(/\s+/) : commas;
      if (!en.length || en.length !== de.length) continue;
      en.forEach((w, i) => {
        const v = this.votes.get(w) ?? new Map<string, number>();
        v.set(de[i], (v.get(de[i]) ?? 0) + 1);
        this.votes.set(w, v);
      });
    }
  }

  finish(updated: string, wanted: Set<string>): German {
    const types: Record<string, string> = {};
    for (const [w, v] of this.votes) types[w] = [...v].sort((a, b) => b[1] - a[1])[0][0];
    Object.assign(types, EXTRA_TYPES);
    return { updated, types, names: Object.fromEntries(Object.entries(this.names).filter(([n, d]) => wanted.has(n) && d !== n)) };
  }
}

/** Tokens are named after their subtypes, so their German name can be put together: "Zombie Knight" → "Zombie-Ritter". */
export function germanName(g: German, name: string): string {
  const words = name.split(' ');
  if (words.every((w) => g.types[w])) return words.map((w) => g.types[w]).join('-');
  return g.names[name] ?? name;
}

export function germanType(g: German, line: string): string {
  const [main, sub] = line.split(' — ');
  const left = main.split(' ').map((w) => CARD_TYPES[w] ?? w);
  // "Artefaktkreatur" and "Legendäre Kreatur" as printed on German cards.
  const kind = left.filter((w) => !['Legendär', 'Verschneit'].includes(w)).map((w, i, a) => (i < a.length - 1 && w === 'Verzauberung' ? 'Verzauberungs' : w)).map((w, i) => (i ? w.toLowerCase() : w)).join('');
  const fem = /(kreatur|verzauberung|schlacht)$/i.test(kind);
  const adj = left.filter((w) => ['Legendär', 'Verschneit'].includes(w)).map((w) => w + (fem ? 'e' : kind === 'Planeswalker' ? 'er' : 'es'));
  return [...adj, kind].join(' ') + (sub ? ` — ${sub.split(' ').map((w) => g.types[w] ?? w).join(', ')}` : '');
}

/** Typed subtypes back to the English ones the rules work with. */
export function englishTypes(g: German, text: string): string {
  const back = new Map(Object.entries({ ...CARD_TYPES, ...g.types }).map(([en, de]) => [de.toLowerCase(), en]));
  return text.trim().split(/[\s,]+/).filter(Boolean).map((w) => back.get(w.toLowerCase()) ?? w[0].toUpperCase() + w.slice(1)).join(' ');
}
