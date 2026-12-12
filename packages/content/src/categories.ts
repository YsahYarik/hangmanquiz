/** Feladványkategóriák. A kód a forrástáblázat PuzzleType oszlopa. */
export interface CategoryInfo {
  code: string;
  label: string;
}

export const CATEGORIES: readonly CategoryInfo[] = [
  { code: 'MOVIE', label: 'Film' },
  { code: 'BOOK', label: 'Könyv' },
  { code: 'QUOTE', label: 'Idézet' },
  { code: 'PROVERB', label: 'Közmondás' },
  { code: 'CELEBRITY', label: 'Híresség' },
];

export const CATEGORY_CODES: ReadonlySet<string> = new Set(CATEGORIES.map((c) => c.code));

export function categoryLabel(code: string): string {
  return CATEGORIES.find((c) => c.code === code)?.label ?? code;
}
