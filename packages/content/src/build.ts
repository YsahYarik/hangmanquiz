/**
 * Feladványsor építése a játékmód szerint (tiszta függvények, injektált véletlennel).
 */
import {
  BABELGRAM_LANGS,
  selectPuzzles,
  shuffle,
  type Helper,
  type HelperMode,
  type LangCode,
  type MatchConfig,
  type Puzzle,
  type Rng,
  type ScoreTable,
} from '@hq/engine';
import type { Concept, ConceptBundle } from './babel';

export interface GameContent {
  contentVersion: string;
  scoreTables: Partial<Record<LangCode, ScoreTable>>;
  /** Egynyelvű (Classic) feladványok nyelvenként, a fogalmakon felül (pl. magyar tesztállomány). */
  classicExtra: Partial<Record<LangCode, Puzzle[]>>;
  concepts: ConceptBundle;
  /** Egy kategória ennyi feladványtól játszható (alapértelmezés: MIN_CATEGORY_SIZE). */
  minCategorySize?: number;
}

function helperIn(bundle: ConceptBundle, c: Concept, lang: LangCode): Helper | undefined {
  if (!c.helper) return undefined;
  const label = bundle.helperLabels[c.helper.type]?.[lang];
  if (!label) return undefined;
  if (c.helper.type === 'equivalent') {
    // a játékos nyelvű megfelelő
    const v = c.variants[lang]?.text;
    return v ? { label, value: v } : undefined;
  }
  const value = c.variants[lang]?.helperValue ?? c.helper.value;
  return value ? { label, value } : undefined;
}

/** Egy fogalom egynyelvű feladványa (segítség a feladvány nyelvén, ha értelmes). */
export function conceptToClassic(bundle: ConceptBundle, c: Concept, lang: LangCode): Puzzle | null {
  const v = c.variants[lang];
  if (!v) return null;
  const p: Puzzle = { id: `${c.id}:${lang}`, category: c.category, lang, text: v.text };
  // A „megfelelő” típusú segítség a feladvány nyelvén maga a megfejtés lenne: kimarad.
  if (c.helper && c.helper.type !== 'equivalent') {
    const h = helperIn(bundle, c, lang);
    if (h) p.helper = h;
  }
  return p;
}

/** Babelgram feladvány: a fogalom egy változata, saját nyelvű vagy feladványnyelvű segítséggel. */
export function conceptToBabel(bundle: ConceptBundle, c: Concept, lang: LangCode, helperMode: HelperMode): Puzzle | null {
  if (helperMode === 'puzzle') return conceptToClassic(bundle, c, lang);
  const v = c.variants[lang];
  if (!v) return null;
  const p: Puzzle = { id: `${c.id}:${lang}`, category: c.category, lang, text: v.text };
  const local: Partial<Record<LangCode, Helper>> = {};
  for (const l of BABELGRAM_LANGS) {
    // Megfelelő típusnál a feladvány saját nyelvén a segítség maga a megfejtés lenne.
    if (c.helper?.type === 'equivalent' && l === lang) continue;
    const h = helperIn(bundle, c, l);
    if (h) local[l] = h;
  }
  if (Object.keys(local).length) p.localHelpers = local;
  return p;
}

/** Egy kategória csak ennyi feladványtól játszható (kevesebbnél ismétlődne / egyoldalú lenne). */
export const MIN_CATEGORY_SIZE = 10;

/** Csak a játszható kategóriák elemei maradnak. */
function playableOnly<T extends { category: string }>(items: T[], min = MIN_CATEGORY_SIZE): T[] {
  const counts = new Map<string, number>();
  for (const it of items) counts.set(it.category, (counts.get(it.category) ?? 0) + 1);
  return items.filter((it) => (counts.get(it.category) ?? 0) >= min);
}

function categoriesOf(items: { category: string }[]): string[] {
  return [...new Set(items.map((i) => i.category))].sort();
}

export function classicPool(content: GameContent, lang: LangCode): Puzzle[] {
  const fromConcepts = content.concepts.concepts
    .map((c) => conceptToClassic(content.concepts, c, lang))
    .filter((p): p is Puzzle => p !== null);
  return playableOnly([...(content.classicExtra[lang] ?? []), ...fromConcepts], content.minCategorySize);
}

function babelConcepts(content: GameContent, languages: readonly LangCode[]) {
  const pool = new Set(languages);
  return playableOnly(content.concepts.concepts.filter((c) => Object.keys(c.variants).some((l) => pool.has(l as LangCode))), content.minCategorySize);
}

/** Játszható kategóriák módonként és nyelvenként (a lobby ezeket kínálja fel). */
export interface CategoryAvailability {
  classic: Partial<Record<LangCode, string[]>>;
  babel: string[];
}

export function categoryAvailability(content: GameContent): CategoryAvailability {
  const classic: Partial<Record<LangCode, string[]>> = {};
  for (const l of BABELGRAM_LANGS) {
    const cats = categoriesOf(classicPool(content, l));
    if (cats.length) classic[l] = cats;
  }
  return { classic, babel: categoriesOf(babelConcepts(content, BABELGRAM_LANGS)) };
}

/** Classic nyelvek, amelyeken van játszható tartalom (legalább 5 feladvány). */
export function classicLanguages(content: GameContent): LangCode[] {
  return BABELGRAM_LANGS.filter((l) => classicPool(content, l).length >= 5);
}

/**
 * Babelgram sorsolás: fogalmak kategóriánként kiegyenlítve, a nyelvek pedig úgy, hogy
 * mindig a legkevésbé használt elérhető nyelv jöjjön (egyezésnél véletlen).
 */
export function babelPuzzles(
  content: GameContent,
  config: Pick<MatchConfig, 'languages' | 'puzzleCount' | 'categories' | 'helperMode'>,
  rng: Rng,
): Puzzle[] {
  const usable = babelConcepts(content, config.languages);
  // A sorsolóhoz fogalmakat „feladványként” adunk át (csak id és kategória számít).
  const picked = selectPuzzles(
    usable.map((c) => ({ id: c.id, category: c.category, text: '' })),
    config.puzzleCount,
    config.categories,
    rng,
  );
  const byId = new Map(usable.map((c) => [c.id, c]));
  const used = new Map<LangCode, number>(config.languages.map((l) => [l, 0]));
  const out: Puzzle[] = [];
  for (const { id } of picked) {
    const c = byId.get(id)!;
    const avail = shuffle(config.languages.filter((l) => c.variants[l]), rng);
    avail.sort((a, b) => used.get(a)! - used.get(b)!);
    const lang = avail[0]!;
    used.set(lang, used.get(lang)! + 1);
    const p = conceptToBabel(content.concepts, c, lang, config.helperMode);
    if (p) out.push(p);
  }
  return out;
}

/** A meccs feladványsora a konfiguráció szerint. */
export function buildMatchPuzzles(content: GameContent, config: MatchConfig, rng: Rng): Puzzle[] {
  if (config.mode === 'babelgram') return babelPuzzles(content, config, rng);
  return selectPuzzles(classicPool(content, config.classicLang), config.puzzleCount, config.categories, rng);
}
