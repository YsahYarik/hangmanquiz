/** Feladványkategóriák. A kód a forrástáblázat PuzzleType oszlopa. */
export interface CategoryInfo {
  code: string;
  label: string;
}

export const CATEGORIES: readonly CategoryInfo[] = [
  { code: 'MOVIE', label: 'Film' },
  { code: 'PROVERB', label: 'Szólás' },
  { code: 'QUOTE', label: 'Idézet' },
  { code: 'COUNTRY', label: 'Ország' },
  { code: 'PERSON', label: 'Híres ember' },
  { code: 'CHARACTER', label: 'Kitalált karakter' },
  { code: 'BOOK', label: 'Könyv' },
];

export const CATEGORY_CODES: ReadonlySet<string> = new Set(CATEGORIES.map((c) => c.code));

export function categoryLabel(code: string): string {
  return CATEGORIES.find((c) => c.code === code)?.label ?? code;
}
