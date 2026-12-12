/**
 * Forrás CSV-k (Google Sheet export) → data/seed/content_hu.json.
 * Futtatás: pnpm content:import
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { puzzlesFromCsv, scoreTableFromCsv } from '../src/normalize';
import { buildSeed } from '../src/seed';
import { summarize, validateScoreTable } from '../src/validate';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
const CONTENT_VERSION = 'hu-test-2026.12.2';

const puzzles = puzzlesFromCsv(readFileSync(join(root, 'source', 'puzzles_hu_test.csv'), 'utf8'));
const scoreTable = scoreTableFromCsv(readFileSync(join(root, 'source', 'chars_hu.csv'), 'utf8'), 'hu-1');

const tableIssues = validateScoreTable(scoreTable);
if (tableIssues.length) {
  for (const i of tableIssues) console.error(`HIBA: ${i.message}`);
  process.exit(1);
}

const approvals = JSON.parse(readFileSync(join(root, 'source', 'reviewed.json'), 'utf8')) as Record<string, string[]>;
delete (approvals as Record<string, unknown>)._leiras;
const { seed, issues, excluded } = buildSeed(puzzles, scoreTable, CONTENT_VERSION, undefined, approvals);
writeFileSync(join(root, 'seed', 'content_hu.json'), JSON.stringify(seed, null, 1) + '\n');

const s = summarize(issues);
console.log(`Beolvasva: ${puzzles.length} feladvány. Seedbe került: ${seed.puzzles.length}. Kizárva: ${excluded.length}.`);
console.log(`Hibák: ${s.errors}, figyelmeztetések: ${s.warnings}. Részletek: pnpm content:validate`);
