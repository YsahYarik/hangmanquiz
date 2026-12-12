/**
 * Feladványtáblázatok (data/source/babel/*.xlsx) → data/babel/concepts.json + import_report.md.
 * Futtatás: pnpm content:babel
 *
 * Több fájl is lehet a mappában (pl. AI-munkamenetek eredményei): a fogalmak egyesülnek.
 * A hibás nyelvi változat kimarad, a fogalom többi nyelve megmarad.
 */
import { readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import readXlsxFile from 'read-excel-file/node';
import type { LangCode } from '@hq/engine';
import { coverage, validateConcepts, type Concept, type ConceptBundle } from '../src/babel';
import { categoryLabel } from '../src/categories';
import { conceptsFromSheets, HELPER_LABELS, mergeConcepts, type SheetIssue } from '../src/sheet';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
const srcDir = join(root, 'source', 'babel');
const files = readdirSync(srcDir)
  .filter((f) => f.endsWith('.xlsx') && !f.startsWith('~$'))
  .sort();

const issues: SheetIssue[] = [];
const lists: { concepts: Concept[]; origins: string[] }[] = [];
let rows = 0;
for (const f of files) {
  const sheets = await readXlsxFile(join(srcDir, f));
  const r = conceptsFromSheets(f, sheets as { sheet: string; data: unknown[][] }[]);
  issues.push(...r.issues);
  lists.push(r);
  rows += r.rows;
}
const merged = mergeConcepts(lists);
issues.push(...merged.issues);

const today = new Date().toISOString().slice(0, 10).replace(/-/g, '.');
const bundle: ConceptBundle = { contentVersion: `babel-${today}`, helperLabels: HELPER_LABELS, concepts: merged.concepts };

// Ellenőrzés: a hibás nyelv kimarad, a nyelv nélkül maradt vagy alapjaiban hibás fogalom is.
const checks = validateConcepts(bundle);
const dropLang = new Map<string, Set<LangCode>>();
const dropConcept = new Set<string>();
for (const i of checks) {
  const where = merged.origins[i.conceptId] ?? i.conceptId;
  issues.push({ severity: i.severity, where: `${where}${i.lang ? ` (${i.lang})` : ''}`, message: i.message });
  if (i.severity !== 'error') continue;
  if (i.lang) {
    if (!dropLang.has(i.conceptId)) dropLang.set(i.conceptId, new Set());
    dropLang.get(i.conceptId)!.add(i.lang);
  } else dropConcept.add(i.conceptId);
}
bundle.concepts = bundle.concepts
  .filter((c) => !dropConcept.has(c.id))
  .map((c) => {
    const drop = dropLang.get(c.id);
    if (!drop) return c;
    return { ...c, variants: Object.fromEntries(Object.entries(c.variants).filter(([l]) => !drop.has(l as LangCode))) };
  })
  .filter((c) => Object.keys(c.variants).length > 0);

writeFileSync(join(root, 'babel', 'concepts.json'), JSON.stringify(bundle, null, 1) + '\n');

// Riport
const byCat = new Map<string, number>();
for (const c of bundle.concepts) byCat.set(c.category, (byCat.get(c.category) ?? 0) + 1);
const errors = issues.filter((i) => i.severity === 'error');
const warnings = issues.filter((i) => i.severity === 'warning');
const lines = [
  `# Tartalomimport – ${today}`,
  '',
  `Fájlok: ${files.join(', ')}`,
  `Beolvasott sorok: ${rows} · Egyesítés után: ${merged.concepts.length} fogalom · Játékba került: ${bundle.concepts.length}`,
  `Hibák: ${errors.length} (a hibás nyelv vagy sor kimaradt) · Figyelmeztetések: ${warnings.length}`,
  '',
  '## Kategóriák',
  '',
  ...[...byCat].map(([c, n]) => `- ${categoryLabel(c)}: ${n}${n < 10 ? ' (10 alatt még nem játszható)' : ''}`),
  '',
  '## Nyelvek',
  '',
  ...Object.entries(coverage(bundle)).map(([l, n]) => `- ${l}: ${n}`),
  '',
  '## Hibák',
  '',
  ...(errors.length ? errors.map((i) => `- ${i.where}: ${i.message}`) : ['Nincs.']),
  '',
  '## Figyelmeztetések',
  '',
  ...(warnings.length ? warnings.map((i) => `- ${i.where}: ${i.message}`) : ['Nincs.']),
  '',
];
writeFileSync(join(root, 'babel', 'import_report.md'), lines.join('\n'));
console.log(lines.slice(0, 5).join('\n'));
console.log(`Részletek: packages/content/data/babel/import_report.md`);
