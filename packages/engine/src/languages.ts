/**
 * Játszható nyelvek: ábécé és karakter-összevonás.
 *
 * Alapelv: ami az adott nyelv hivatalos ábécéjében külön betű, az külön billentyű
 * (pl. magyar Á, lengyel Ł, spanyol Ñ, német Ä/Ö/Ü/ẞ). Az a mellékjel, amely nem önálló
 * betű, az alapbetűre vonódik össze (pl. francia É → E, olasz È → E, spanyol Á → A).
 * Felfedéskor a lapkán mindig az eredeti, ékezetes karakter látszik.
 */
import { HU_ALPHABET } from './alphabet';

export type LangCode = 'hu' | 'en' | 'de' | 'fr' | 'es' | 'it' | 'pl';

export interface LanguageDef {
  code: LangCode;
  /** A nyelv neve a saját nyelvén. */
  name: string;
  /** Zászló emoji a feladvány mellé. */
  flag: string;
  alphabet: readonly string[];
  /** Billentyűzetsorok (a felület ebben a sorrendben rajzolja). */
  keyboard: readonly (readonly string[])[];
}

const AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export const LANGUAGES: Record<LangCode, LanguageDef> = {
  hu: {
    code: 'hu', name: 'Magyar', flag: '🇭🇺', alphabet: HU_ALPHABET,
    keyboard: [['Ö', 'Ü', 'Ó'], 'QWERTZUIOPŐÚ'.split(''), 'ASDFGHJKLÉÁŰ'.split(''), 'ÍYXCVBNM'.split('')],
  },
  en: {
    code: 'en', name: 'English', flag: '🇬🇧', alphabet: AZ,
    keyboard: ['QWERTYUIOP'.split(''), 'ASDFGHJKL'.split(''), 'ZXCVBNM'.split('')],
  },
  de: {
    code: 'de', name: 'Deutsch', flag: '🇩🇪', alphabet: [...AZ, 'Ä', 'Ö', 'Ü', 'ẞ'],
    keyboard: ['QWERTZUIOPÜ'.split(''), 'ASDFGHJKLÖÄ'.split(''), 'YXCVBNMẞ'.split('')],
  },
  fr: {
    code: 'fr', name: 'Français', flag: '🇫🇷', alphabet: AZ,
    keyboard: ['AZERTYUIOP'.split(''), 'QSDFGHJKLM'.split(''), 'WXCVBN'.split('')],
  },
  es: {
    code: 'es', name: 'Español', flag: '🇪🇸', alphabet: [...AZ, 'Ñ'],
    keyboard: ['QWERTYUIOP'.split(''), 'ASDFGHJKLÑ'.split(''), 'ZXCVBNM'.split('')],
  },
  it: {
    code: 'it', name: 'Italiano', flag: '🇮🇹', alphabet: AZ,
    keyboard: ['QWERTYUIOP'.split(''), 'ASDFGHJKL'.split(''), 'ZXCVBNM'.split('')],
  },
  pl: {
    code: 'pl', name: 'Polski', flag: '🇵🇱', alphabet: [...AZ, 'Ą', 'Ć', 'Ę', 'Ł', 'Ń', 'Ó', 'Ś', 'Ź', 'Ż'],
    keyboard: [
      'ĄĆĘŁŃÓŚŹŻ'.split(''),
      'QWERTYUIOP'.split(''),
      'ASDFGHJKL'.split(''),
      'ZXCVBNM'.split(''),
    ],
  },
};

/** A Babelgram mód első kiadásának nyelvei. */
export const BABELGRAM_LANGS: readonly LangCode[] = ['hu', 'en', 'de', 'fr', 'es', 'it', 'pl'];

const SETS = new Map<LangCode, ReadonlySet<string>>(
  Object.values(LANGUAGES).map((l) => [l.code, new Set(l.alphabet)]),
);

/** Ligatúrák: egy karakter, de két betűnek számítana – a tartalomban kiírva kell szerepelniük. */
export const LIGATURES = ['Œ', 'Æ', 'œ', 'æ'];

/**
 * Egy karakter tippelhető alakja az adott nyelvben, vagy null, ha nem betű / nem tippelhető.
 * Pl. fold('fr', 'é') = 'E', fold('hu', 'é') = 'É', fold('de', 'ß') = 'ẞ'.
 */
export function foldChar(lang: LangCode, ch: string): string | null {
  const nfc = ch.normalize('NFC');
  const upper = nfc === 'ß' ? 'ẞ' : nfc.toLocaleUpperCase(lang);
  const set = SETS.get(lang)!;
  if (lang === 'hu') {
    const fixed = upper === 'Õ' || upper === 'Ô' ? 'Ő' : upper === 'Û' || upper === 'Ũ' ? 'Ű' : upper;
    return set.has(fixed) ? fixed : null;
  }
  if (set.has(upper)) return upper;
  if ([...upper].length !== 1) return null;
  const base = upper.normalize('NFD')[0]!;
  return set.has(base) ? base : null;
}

export function isGuessableIn(lang: LangCode, ch: string): boolean {
  return foldChar(lang, ch) !== null;
}
