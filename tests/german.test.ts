import { describe, expect, it } from 'vitest';
import { BASIC, GermanBuilder, englishTypes, germanName, germanType } from '../src/data/german.ts';
import { searchNames, searchTokens } from '../src/data/search.ts';
import { seedToken } from '../src/data/seed.ts';

const tokens = ['Treasure', 'Food', 'Pest', 'Fractal', 'Zombie', 'Squirrel'].map(seedToken).filter((d) => d !== null);
const top = (q: string) => searchTokens(tokens, q, BASIC)[0]?.faces[0].name;

describe('German names', () => {
  it('learns subtypes and names from German printings', () => {
    const b = new GermanBuilder();
    const card = (name: string, printed_name: string, type_line: string, printed_type_line: string, lang = 'de') => ({ lang, name, printed_name, type_line, printed_type_line });
    b.add(card('A', 'Ah', 'Creature — Otter Wizard', 'Kreatur — Otter, Zauberer'));
    b.add(card('B', 'Be', 'Creature — Wizard', 'Kreatur — Zauberer'));
    b.add(card('C', 'Zeh', 'Creature — Wizard', 'Kreatur — Hexer'));
    b.add(card('D', 'De', 'Creature — Yeti', 'Créature — Yéti', 'fr'));
    const g = b.finish('x', new Set(['A']));
    expect([g.types.Wizard, g.types.Otter, g.types.Yeti]).toEqual(['Zauberer', 'Otter', undefined]);
    expect(g.names).toEqual({ A: 'Ah' });
  });
  it('puts names and type lines together', () => {
    expect(germanName(BASIC, 'Zombie Knight')).toBe('Zombie-Ritter');
    expect(germanName(BASIC, 'Doubling Season')).toBe('Doubling Season');
    expect(germanType(BASIC, 'Legendary Artifact Creature — Construct')).toBe('Legendäre Artefaktkreatur — Konstrukt');
    expect(germanType(BASIC, 'Artifact — Treasure')).toBe('Artefakt — Schatz');
  });
  it('turns typed subtypes back into English', () => expect(englishTypes(BASIC, 'katze, Ritter Otter')).toBe('Cat Knight Otter'));
});

describe('search', () => {
  it.each([['Schatz', 'Treasure'], ['schätze', 'Treasure'], ['schaedling', 'Pest'], ['Schadling', 'Pest'], ['Eichhörnchen', 'Squirrel'], ['Eichhörchen', 'Squirrel'], ['zombie 2/2', 'Zombie'], ['squirrel', 'Squirrel']])('%s', (q, name) => expect(top(q)).toBe(name));
  it('finds cards by either name', () => {
    const de = { ...BASIC, names: { 'Doubling Season': 'Zeit der Verdopplung' } };
    expect(searchNames(['Doubling Season', 'Fable'], 'verdopp', de)).toEqual(['Doubling Season']);
    expect(searchNames(['Doubling Season', 'Fable'], 'doubl', de)).toEqual(['Doubling Season']);
  });
});
