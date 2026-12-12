import type { Puzzle, ScoreTable } from '@hq/engine';
import { HU_ALPHABET, isGuessable, isLetter, splitChars } from '@hq/engine';
import { CATEGORY_CODES } from './categories.js';

export type Severity = 'error' | 'warning';

export interface Issue {
  severity: Severity;
  puzzleId?: string;
  code:
    | 'duplicate_id'
    | 'duplicate_text'
    | 'unknown_category'
    | 'unknown_letter'
    | 'empty_text'
    | 'too_short'
    | 'too_long'
    | 'half_helper'
    | 'helper_unknown_letter'
    | 'alternatives'
    | 'parenthesis'
    | 'sensitive'
    | 'score_missing'
    | 'score_extra';
  message: string;
}

export interface ValidationOptions {
  minLetters: number;
  maxChars: number;
  /** Kisbetűs szótövek; ha a feladványban előfordulnak, kézi átnézést kérünk. */
  sensitiveTerms: readonly string[];
}

export const DEFAULT_VALIDATION: ValidationOptions = {
  minLetters: 3,
  maxChars: 70,
  sensitiveTerms: ['cigány', 'zsidó', 'tót', 'néger', 'buzi', 'nyomorék'],
};

/** Ellenőrzi a pontozótáblát: minden ábécébetűnek legyen pontja, és ne legyen fölösleges kulcs. */
export function validateScoreTable(table: ScoreTable): Issue[] {
  const issues: Issue[] = [];
  for (const ch of HU_ALPHABET) {
    if (typeof table.scores[ch] !== 'number') {
      issues.push({ severity: 'error', code: 'score_missing', message: `Hiányzó pontszám: ${ch}` });
    }
  }
  const alphabet = new Set<string>(HU_ALPHABET);
  for (const ch of Object.keys(table.scores)) {
    if (!alphabet.has(ch)) {
      issues.push({ severity: 'error', code: 'score_extra', message: `Ismeretlen betű a pontozótáblában: ${ch}` });
    }
  }
  return issues;
}

function unknownLetters(text: string): string[] {
  return [...new Set(splitChars(text).filter((c) => isLetter(c) && !isGuessable(c)))];
}

function wordMatch(text: string, term: string): boolean {
  // Szókezdetre illesztünk, hogy a „tót” ne találjon a „kitótol”-ra, de a „tótnak”-ra igen.
  const re = new RegExp(`(^|[^\\p{L}])${term}`, 'iu');
  return re.test(text);
}

export function validatePuzzles(
  puzzles: readonly Puzzle[],
  options: ValidationOptions = DEFAULT_VALIDATION,
): Issue[] {
  const issues: Issue[] = [];
  const ids = new Map<string, number>();
  const texts = new Map<string, string>();

  for (const p of puzzles) {
    const at = (severity: Severity, code: Issue['code'], message: string) =>
      issues.push({ severity, puzzleId: p.id, code, message });

    ids.set(p.id, (ids.get(p.id) ?? 0) + 1);
    if (ids.get(p.id) === 2) at('error', 'duplicate_id', `Ismétlődő azonosító: ${p.id}`);

    if (!CATEGORY_CODES.has(p.category)) at('error', 'unknown_category', `Ismeretlen kategória: ${p.category}`);

    if (p.text.trim() === '') {
      at('error', 'empty_text', 'Üres feladvány');
      continue;
    }

    const key = `${p.category}|${p.text.toLocaleLowerCase('hu-HU')}`;
    const first = texts.get(key);
    if (first) at('warning', 'duplicate_text', `Ugyanaz a szöveg, mint ${first}`);
    else texts.set(key, p.id);

    const unknown = unknownLetters(p.text);
    if (unknown.length) at('error', 'unknown_letter', `Nem tippelhető betű: ${unknown.join(' ')}`);

    const letters = splitChars(p.text).filter(isGuessable).length;
    if (letters < options.minLetters) at('error', 'too_short', `Túl rövid (${letters} betű)`);
    if (p.text.length > options.maxChars) at('warning', 'too_long', `Hosszú (${p.text.length} karakter)`);

    if (p.text.includes('/')) at('warning', 'alternatives', 'Perjeles változatok – egy alakot válassz');
    if (/[()]/.test(p.text)) at('warning', 'parenthesis', 'Zárójeles rész – döntsd el, része-e a megfejtésnek');

    if (p.helper) {
      if (!p.helper.label || !p.helper.value) at('error', 'half_helper', 'Félig kitöltött segítő');
      const hu = unknownLetters(p.helper.value);
      if (hu.length) at('error', 'helper_unknown_letter', `Nem tippelhető betű a segítőben: ${hu.join(' ')}`);
    }

    const hits = options.sensitiveTerms.filter((t) => wordMatch(p.text, t));
    if (hits.length) at('warning', 'sensitive', `Kényes kifejezés, kézi átnézés kell: ${hits.join(', ')}`);
  }
  return issues;
}

export function summarize(issues: readonly Issue[]): { errors: number; warnings: number } {
  return {
    errors: issues.filter((i) => i.severity === 'error').length,
    warnings: issues.filter((i) => i.severity === 'warning').length,
  };
}
