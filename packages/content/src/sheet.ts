/**
 * Feladványtáblázat (xlsx, kategóriánként egy fül) → többnyelvű fogalmak.
 * Tiszta függvények: a fájlolvasás a scripts/babel-import.ts dolga.
 *
 * Fülszerkezet: első sor fejléc. „<Kifejezés> – <nyelv>” oszlopok a feladvány szövegei,
 * utánuk a helper: egyetlen oszlop (minden nyelven közös érték) vagy „<Helper> – <nyelv>” oszlopok.
 */
import { BABELGRAM_LANGS, type LangCode } from '@hq/engine';
import type { Concept, ConceptBundle, HelperType } from './babel';

export interface SheetInput {
  sheet: string;
  data: unknown[][];
}

/** Fülnév → kategóriakód és helpertípus. */
export const SHEET_CATEGORIES: Record<string, { category: string; helper: HelperType }> = {
  Film: { category: 'MOVIE', helper: 'director' },
  Szólás: { category: 'PROVERB', helper: 'equivalent' },
  Idézet: { category: 'QUOTE', helper: 'speaker' },
  Ország: { category: 'COUNTRY', helper: 'continent' },
  'Híres ember': { category: 'PERSON', helper: 'occupation' },
  'Kitalált karakter': { category: 'CHARACTER', helper: 'story' },
};

/** A helper címkéje a játékos nyelvén. */
export const HELPER_LABELS: ConceptBundle['helperLabels'] = {
  director: { hu: 'Rendező', en: 'Director', de: 'Regie', fr: 'Réalisation', es: 'Dirección', it: 'Regia', pl: 'Reżyseria' },
  equivalent: { hu: 'A te nyelveden', en: 'In your language', de: 'In deiner Sprache', fr: 'Dans ta langue', es: 'En tu idioma', it: 'Nella tua lingua', pl: 'W twoim języku' },
  speaker: { hu: 'Ki mondta', en: 'Said by', de: 'Gesagt von', fr: 'Dit par', es: 'Dicho por', it: 'Detto da', pl: 'Autor' },
  continent: { hu: 'Kontinens', en: 'Continent', de: 'Kontinent', fr: 'Continent', es: 'Continente', it: 'Continente', pl: 'Kontynent' },
  occupation: { hu: 'Foglalkozás', en: 'Occupation', de: 'Beruf', fr: 'Profession', es: 'Profesión', it: 'Professione', pl: 'Zawód' },
  story: { hu: 'Történet', en: 'Story', de: 'Geschichte', fr: 'Histoire', es: 'Historia', it: 'Storia', pl: 'Historia' },
};

export interface SheetIssue {
  severity: 'error' | 'warning';
  /** Forrás: „fájl / fül / sor”. */
  where: string;
  message: string;
}

export interface SheetResult {
  concepts: Concept[];
  /** Fogalmanként a forrás helye („fájl / fül / sor”), a riporthoz. */
  origins: string[];
  issues: SheetIssue[];
  /** Beolvasott, nem üres sorok száma. */
  rows: number;
}

const LANGS = new Set<string>(BABELGRAM_LANGS);

function cell(v: unknown): string {
  if (v === null || v === undefined) return '';
  return String(v).normalize('NFC').replace(/\s+/g, ' ').trim();
}

function parseHeader(h: string): { name: string; lang?: LangCode } {
  const m = /^(.*?)\s*[–-]\s*([a-z]{2})$/.exec(h);
  if (m && LANGS.has(m[2]!)) return { name: m[1]!, lang: m[2] as LangCode };
  return { name: h };
}

/** Ékezet és írásjel nélküli azonosítórész, legfeljebb 6 szó. */
export function slug(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/ß/g, 'ss')
    .replace(/[łŁ]/g, 'l')
    .replace(/[œŒ]/g, 'oe')
    .replace(/[æÆ]/g, 'ae')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .slice(0, 6)
    .join('_');
}

/** Egy fájl füleinek feldolgozása. `file` csak a hibaüzenetekhez kell. */
export function conceptsFromSheets(file: string, sheets: SheetInput[]): SheetResult {
  const issues: SheetIssue[] = [];
  const concepts: Concept[] = [];
  const origins: string[] = [];
  let rows = 0;
  for (const { sheet, data } of sheets) {
    const meta = SHEET_CATEGORIES[sheet];
    if (!meta) {
      issues.push({ severity: 'warning', where: `${file} / ${sheet}`, message: 'Ismeretlen fül, kimarad' });
      continue;
    }
    const header = (data[0] ?? []).map(cell);
    const textCols: [number, LangCode][] = [];
    const helperCols: [number, LangCode | null][] = [];
    let exprName: string | undefined;
    header.forEach((h, i) => {
      if (!h) return;
      const { name, lang } = parseHeader(h);
      exprName ??= name;
      if (lang && name === exprName) textCols.push([i, lang]);
      else helperCols.push([i, lang ?? null]);
    });
    if (!textCols.length) {
      issues.push({ severity: 'error', where: `${file} / ${sheet}`, message: 'Nem található nyelvi oszlop a fejlécben' });
      continue;
    }
    if (meta.helper !== 'equivalent' && !helperCols.length) {
      issues.push({ severity: 'error', where: `${file} / ${sheet}`, message: 'Hiányzik a helper oszlop' });
    }
    const sharedHelper = helperCols.find(([, l]) => l === null)?.[0];

    data.slice(1).forEach((raw, idx) => {
      const where = `${file} / ${sheet} / ${idx + 2}. sor`;
      const variants: Concept['variants'] = {};
      for (const [i, lang] of textCols) {
        const text = cell(raw[i]);
        if (text) variants[lang] = { text };
      }
      const langs = Object.keys(variants) as LangCode[];
      const helperFilled = helperCols.some(([i]) => cell(raw[i]));
      if (!langs.length) {
        if (helperFilled) issues.push({ severity: 'error', where, message: 'Van helper, de nincs kifejezés' });
        return;
      }
      rows++;
      for (const [i, lang] of helperCols) {
        if (!lang) continue;
        const v = cell(raw[i]);
        if (!v) continue;
        if (variants[lang]) variants[lang]!.helperValue = v;
        else issues.push({ severity: 'warning', where, message: `Helper van (${lang}), de kifejezés nincs ezen a nyelven` });
      }
      const ref = variants.en?.text ?? variants[langs[0]!]!.text;
      const concept: Concept = {
        id: `${meta.category.toLowerCase()}_${slug(ref)}`,
        category: meta.category,
        helper: { type: meta.helper },
        variants,
        status: 'draft',
        verify: [],
      };
      if (sharedHelper !== undefined) {
        const v = cell(raw[sharedHelper]);
        if (v) concept.helper!.value = v;
      }
      if (meta.helper === 'director' && !concept.helper!.value) issues.push({ severity: 'error', where, message: 'Hiányzik a rendező' });
      concepts.push(concept);
      origins.push(where);
    });
  }
  return { concepts, origins, issues, rows };
}

/**
 * Több fájl fogalmainak egyesítése. Azonos fogalom (kategórián belül bármely nyelven azonos
 * szöveg) egy fogalommá olvad; ütközésnél az első érték marad.
 */
export function mergeConcepts(lists: { concepts: Concept[]; origins?: string[] }[]): {
  concepts: Concept[];
  /** Végső azonosító → első forráshely. */
  origins: Record<string, string>;
  issues: SheetIssue[];
} {
  const issues: SheetIssue[] = [];
  const out: Concept[] = [];
  const originOf = new Map<Concept, string>();
  const byKey = new Map<string, Concept>();
  const keysOf = (c: Concept) =>
    Object.entries(c.variants).map(([l, v]) => `${c.category}:${l}:${v!.text.toLocaleLowerCase(l)}`);
  for (const list of lists) {
    list.concepts.forEach((c, idx) => {
      const where = list.origins?.[idx] ?? c.id;
      const existing = keysOf(c).map((k) => byKey.get(k)).find(Boolean);
      if (!existing) {
        const copy: Concept = { ...c, helper: c.helper && { ...c.helper }, variants: { ...c.variants } };
        out.push(copy);
        originOf.set(copy, where);
        for (const k of keysOf(copy)) byKey.set(k, copy);
        return;
      }
      for (const [l, v] of Object.entries(c.variants) as [LangCode, NonNullable<Concept['variants'][LangCode]>][]) {
        const cur = existing.variants[l];
        if (!cur) existing.variants[l] = v;
        else if (cur.text !== v.text) {
          issues.push({ severity: 'warning', where, message: `Két különböző ${l} szöveg: „${cur.text}” / „${v.text}” – az első marad` });
        } else if (!cur.helperValue && v.helperValue) cur.helperValue = v.helperValue;
      }
      if (existing.helper && c.helper?.value && !existing.helper.value) existing.helper.value = c.helper.value;
      for (const k of keysOf(existing)) byKey.set(k, existing);
    });
  }
  // Az azonosító egyedi maradjon (két külön fogalom azonos referencianévvel).
  const seen = new Map<string, number>();
  for (const c of out) {
    const n = (seen.get(c.id) ?? 0) + 1;
    seen.set(c.id, n);
    if (n > 1) c.id = `${c.id}_${n}`;
  }
  return { concepts: out, origins: Object.fromEntries(out.map((c) => [c.id, originOf.get(c)!])), issues };
}
