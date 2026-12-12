/** Részletes tartalomellenőrzési riport a forrás CSV-ről. Kilépési kód 1, ha van hiba. */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { puzzlesFromCsv, scoreTableFromCsv } from '../src/normalize.js';
import { summarize, validatePuzzles, validateScoreTable } from '../src/validate.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'source');
const puzzles = puzzlesFromCsv(readFileSync(join(root, 'puzzles_hu_test.csv'), 'utf8'));
const table = scoreTableFromCsv(readFileSync(join(root, 'chars_hu.csv'), 'utf8'), 'hu-1');

const issues = [...validateScoreTable(table), ...validatePuzzles(puzzles)];
const byId = new Map(puzzles.map((p) => [p.id, p]));
for (const i of issues) {
  const p = i.puzzleId ? byId.get(i.puzzleId) : undefined;
  const where = p ? `${p.id} [${p.category}] „${p.text}”` : '';
  console.log(`${i.severity === 'error' ? 'HIBA ' : 'FIGY.'} ${i.code.padEnd(16)} ${where} – ${i.message}`);
}
const s = summarize(issues);
console.log(`\nÖsszesen: ${s.errors} hiba, ${s.warnings} figyelmeztetés, ${puzzles.length} feladvány.`);
process.exit(s.errors > 0 ? 1 : 0);
