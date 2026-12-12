import { splitChars } from './alphabet';
import { foldChar, type LangCode } from './languages';

/**
 * Egy maszkolt karakterhely.
 * - `letter`: tippelhető betű helye. `char` csak felfedés után van kitöltve (az eredeti,
 *   ékezetes nagybetű, pl. francia É), `key` a tippelhető alak (pl. E).
 * - `fixed`: szóköz, írásjel, szám, a nyelv ábécéjén kívüli betű: azonnal látható.
 */
export type MaskCell =
  | { kind: 'letter'; char: string | null }
  | { kind: 'fixed'; char: string };

function displayChar(lang: LangCode, raw: string, key: string): string {
  if (lang === 'hu') return key;
  if (raw === 'ß') return 'ẞ';
  const up = raw.toLocaleUpperCase(lang);
  return [...up].length === 1 ? up : key;
}

/** Szöveg maszkolása a felfedett (tippelhető alakú) karakterek alapján. */
export function maskText(text: string, revealed: ReadonlySet<string>, lang: LangCode = 'hu'): MaskCell[] {
  return splitChars(text).map((raw) => {
    const key = foldChar(lang, raw);
    if (key) return { kind: 'letter', char: revealed.has(key) ? displayChar(lang, raw, key) : null };
    if (raw === ' ') return { kind: 'fixed', char: ' ' };
    const up = raw.toLocaleUpperCase(lang);
    return { kind: 'fixed', char: [...up].length === 1 ? up : raw };
  });
}

/** Egy (tippelhető alakú) karakter előfordulásainak száma a szövegben. */
export function countChar(text: string, key: string, lang: LangCode = 'hu'): number {
  let n = 0;
  for (const raw of splitChars(text)) if (foldChar(lang, raw) === key) n++;
  return n;
}

/** A szövegben szereplő tippelhető betűk halmaza (tippelhető alakban). */
export function lettersOf(text: string, lang: LangCode = 'hu'): Set<string> {
  const out = new Set<string>();
  for (const raw of splitChars(text)) {
    const k = foldChar(lang, raw);
    if (k) out.add(k);
  }
  return out;
}

/** Igaz, ha a szöveg minden betűje fel van fedve. */
export function isFullyRevealed(text: string, revealed: ReadonlySet<string>, lang: LangCode = 'hu'): boolean {
  for (const ch of lettersOf(text, lang)) if (!revealed.has(ch)) return false;
  return true;
}
