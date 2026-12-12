/**
 * Forrás CSV-k (Google Sheet export) → data/seed/content_hu.json.
 * Futtatás: pnpm content:import
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { puzzlesFromCsv, scoreTableFromCsv } from '../src/normalize.js';
import { buildSeed } from '../src/seed.js';
import { summarize, validateScoreTable } from '../src/validate.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
const CONTENT_VERSION = 'hu-test-2026.12.1';

const puzzles = puzzlesFromCsv(readFileSync(join(root, 'source', 'puzzles_hu_test.csv'), 'utf8'));
const scoreTable = scoreTableFromCsv(readFileSync(join(root, 'source', 'chars_hu.csv'), 'utf8'), 'hu-1');

const tableIssues = validateScoreTable(scoreTable);
if (tableIssues.length) {
  for (const i of tableIssues) console.error(`HIBA: ${i.message}`);
  process.exit(1);
}

const { seed, issues, excluded } = buildSeed(puzzles, scoreTable, CONTENT_VERSION);
writeFileSync(join(root, 'seed', 'content_hu.json'), JSON.stringify(seed, null, 1) + '\n');

const s = summarize(issues);
console.log(`Beolvasva: ${puzzles.length} feladvány. Seedbe került: ${seed.puzzles.length}. Kizárva: ${excluded.length}.`);
console.log(`Hibák: ${s.errors}, figyelmeztetések: ${s.warnings}. Részletek: pnpm content:validate`);
