import { BASIC, englishTypes, germanName, germanType } from './data/german.ts';
import { useLibrary } from './data/library.ts';
import type { Face } from './domain/types.ts';
import { locale } from './i18n.ts';

const german = () => useLibrary.getState().german ?? BASIC;

/** What the interface calls a token or card. The rules keep working with the English name. */
export const cardName = (name: string) => (locale() === 'de' ? germanName(german(), name) : name);
export const faceName = (f: Pick<Face, 'name' | 'de'>) => (locale() === 'de' ? f.de ?? germanName(german(), f.name) : f.name);
export const typeLine = (type: string) => (locale() === 'de' ? germanType(german(), type) : type);
/** "Cat 2/2" → "Katze 2/2". */
export const specName = (spec: string) => spec.replace(/^(.*?)( \d+\/\d+)?$/, (_, n: string, pt = '') => cardName(n) + pt);
/** Subtypes typed in either language. */
export const toEnglishTypes = (text: string) => englishTypes(german(), text);
export const nameWithCount = (f: Pick<Face, 'name' | 'de'>, n: number) => `${faceName(f)} ×${n}`;
