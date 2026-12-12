/**
 * Többnyelvű (Babelgram) tartalommodell: egy fogalom több nyelvi változattal.
 * A Classic mód egyetlen nyelv változatait használja; a Babelgram mód keveri a nyelveket.
 */
import { BABELGRAM_LANGS, foldChar, LIGATURES, type LangCode } from '@hq/engine';
import { CATEGORY_CODES } from './categories';

/**
 * director: közös érték (rendező), a címke a játékos nyelvén.
 * equivalent: a segítség a játékos saját nyelvű változata (szólások).
 * speaker / continent / occupation / story: nyelvenkénti érték (ConceptVariant.helperValue),
 * vagy ha nincs, a közös `helper.value`.
 */
export type HelperType = 'director' | 'equivalent' | 'speaker' | 'continent' | 'occupation' | 'story';

export interface ConceptVariant {
  text: string;
  /** Nyelvspecifikus segítő érték, ha eltér a közöstől (pl. átírt név). */
  helperValue?: string;
}

export interface Concept {
  id: string;
  category: string;
  helper?: { type: HelperType; value?: string };
  variants: Partial<Record<LangCode, ConceptVariant>>;
  status: 'draft' | 'reviewed';
  /** Anyanyelvi ellenőrzésre váró változatok. */
  verify: LangCode[];
}

export interface ConceptBundle {
  contentVersion: string;
  helperLabels: Partial<Record<HelperType, Partial<Record<LangCode, string>>>>;
  concepts: Concept[];
}

export interface ConceptIssue {
  severity: 'error' | 'warning';
  conceptId: string;
  lang?: LangCode;
  message: string;
}

const KNOWN_LANGS = new Set<string>(BABELGRAM_LANGS);

function badChars(lang: LangCode, text: string): string[] {
  const out = new Set<string>();
  for (const ch of text.normalize('NFC')) {
    if (LIGATURES.includes(ch)) out.add(ch);
    else if (/\p{L}/u.test(ch) && foldChar(lang, ch) === null) out.add(ch);
  }
  return [...out];
}

export function validateConcepts(bundle: ConceptBundle): ConceptIssue[] {
  const issues: ConceptIssue[] = [];
  const ids = new Set<string>();
  for (const c of bundle.concepts) {
    const err = (message: string, lang?: LangCode) =>
      issues.push({ severity: 'error', conceptId: c.id, message, ...(lang ? { lang } : {}) });
    const warn = (message: string, lang?: LangCode) =>
      issues.push({ severity: 'warning', conceptId: c.id, message, ...(lang ? { lang } : {}) });

    if (ids.has(c.id)) err('Ismétlődő azonosító');
    ids.add(c.id);
    if (!CATEGORY_CODES.has(c.category)) err(`Ismeretlen kategória: ${c.category}`);
    const langs = Object.keys(c.variants) as LangCode[];
    if (langs.length === 0) err('Nincs egyetlen nyelvi változat sem');
    if (c.helper?.type === 'director' && !c.helper.value) err('Rendező segítőnél hiányzik az érték');
    if (c.helper && !bundle.helperLabels[c.helper.type]) err(`Ismeretlen segítőtípus: ${c.helper.type}`);

    for (const lang of langs) {
      if (!KNOWN_LANGS.has(lang)) {
        err(`Nem támogatott nyelv: ${lang}`);
        continue;
      }
      const v = c.variants[lang]!;
      const text = v.text.normalize('NFC');
      if (text !== text.trim() || /\s{2,}/.test(text)) err('Fölösleges szóköz', lang);
      if (/[\/()"„”“«»]/.test(text)) err('Perjel, zárójel vagy idézőjel a szövegben', lang);
      const bad = badChars(lang, text);
      if (bad.length) err(`Nem tippelhető karakter: ${bad.join(' ')}`, lang);
      const letters = [...text].filter((ch) => foldChar(lang, ch) !== null).length;
      if (letters < 3) err(`Túl rövid (${letters} betű)`, lang);
      if (text.length > 70) warn(`Hosszú (${text.length} karakter)`, lang);
      if (c.helper && !bundle.helperLabels[c.helper.type]?.[lang]) err('Hiányzó segítőcímke ezen a nyelven', lang);
      if (v.helperValue !== undefined) {
        if (v.helperValue.length > 40) warn(`Hosszú segítség (${v.helperValue.length} karakter)`, lang);
      } else if (c.helper && c.helper.type !== 'equivalent' && !c.helper.value) warn('Hiányzó segítség', lang);
    }
    for (const lang of c.verify) if (!c.variants[lang]) warn(`Ellenőrzésre jelölt, de hiányzó nyelv: ${lang}`);
  }
  return issues;
}

/** Nyelvenkénti lefedettség: hány fogalom érhető el az adott nyelven. */
export function coverage(bundle: ConceptBundle): Record<string, number> {
  const out: Record<string, number> = {};
  for (const c of bundle.concepts) for (const l of Object.keys(c.variants)) out[l] = (out[l] ?? 0) + 1;
  return out;
}
