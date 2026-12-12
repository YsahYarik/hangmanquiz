import type { Helper, Puzzle, ScoreTable } from '@hq/engine';
import { normalizeChar } from '@hq/engine';
import { parseCsv } from './csv.js';

/** Szöveg tisztítása: NFC, szélek levágása, többszörös szóköz összevonása. */
export function cleanText(text: string): string {
  return text.normalize('NFC').replace(/\s+/g, ' ').trim();
}

/** A „Rendező:” formájú címkéből „Rendező”. */
export function cleanLabel(label: string): string {
  return cleanText(label).replace(/:$/, '').trim();
}

/** Puzzle_HUN CSV → feladványlista. Oszlopok: Id, PuzzleType, PuzzleText, Helper type, Helper. */
export function puzzlesFromCsv(csv: string): Puzzle[] {
  const [header, ...rows] = parseCsv(csv);
  if (!header || header[0] !== 'Id') throw new Error('Váratlan fejléc a feladvány CSV-ben');
  return rows
    .filter((r) => r.some((c) => c.trim() !== ''))
    .map((r) => {
      const [id = '', category = '', text = '', label = '', value = ''] = r;
      const puzzle: Puzzle = { id: id.trim(), category: category.trim(), text: cleanText(text) };
      const l = cleanLabel(label);
      const v = cleanText(value);
      if (l || v) puzzle.helper = { label: l, value: v } satisfies Helper;
      return puzzle;
    });
}

/** Char_HUN CSV → pontozótábla. Oszlopok: Id, Name, Character, Score. */
export function scoreTableFromCsv(csv: string, version: string): ScoreTable {
  const [header, ...rows] = parseCsv(csv);
  if (!header || header[2] !== 'Character') throw new Error('Váratlan fejléc a karakter CSV-ben');
  const scores: Record<string, number> = {};
  for (const r of rows) {
    const ch = r[2]?.trim();
    if (!ch) continue;
    const score = Number(r[3]);
    if (!Number.isFinite(score)) throw new Error(`Hibás pontszám: ${ch}`);
    scores[normalizeChar(ch)] = score;
  }
  return { version, scores };
}
