import { isGuessable, normalizeChar, splitChars } from './alphabet.js';

/**
 * Egy maszkolt karakterhely.
 * - `letter`: tippelhető betű helye. `char` csak felfedés után van kitöltve.
 * - `fixed`: szóköz, írásjel, szám: azonnal látható.
 */
export type MaskCell =
  | { kind: 'letter'; char: string | null }
  | { kind: 'fixed'; char: string };

/** Szöveg maszkolása a felfedett karakterek alapján. A megjelenítés nagybetűs. */
export function maskText(text: string, revealed: ReadonlySet<string>): MaskCell[] {
  return splitChars(text).map((raw) => {
    const n = normalizeChar(raw);
    if (isGuessable(n)) {
      return { kind: 'letter', char: revealed.has(n) ? n : null };
    }
    return { kind: 'fixed', char: raw === ' ' ? ' ' : n };
  });
}

/** Egy karakter előfordulásainak száma a szövegben (normalizálva). */
export function countChar(text: string, ch: string): number {
  const target = normalizeChar(ch);
  let n = 0;
  for (const raw of splitChars(text)) {
    if (normalizeChar(raw) === target) n++;
  }
  return n;
}

/** A szövegben szereplő tippelhető betűk halmaza. */
export function lettersOf(text: string): Set<string> {
  const out = new Set<string>();
  for (const raw of splitChars(text)) {
    const n = normalizeChar(raw);
    if (isGuessable(n)) out.add(n);
  }
  return out;
}

/** Igaz, ha a szöveg minden betűje fel van fedve. */
export function isFullyRevealed(text: string, revealed: ReadonlySet<string>): boolean {
  for (const ch of lettersOf(text)) {
    if (!revealed.has(ch)) return false;
  }
  return true;
}
