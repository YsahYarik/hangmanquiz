import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, seededRng, validateConfig } from '@hq/engine';
import { BUNDLED_CONTENT, buildMatchPuzzles, classicLanguages, classicPool } from '../src/index';

describe('feladványsor építése', () => {
  it('Classic magyar: tesztállomány + fogalmak, minden feladvány magyar', () => {
    const pool = classicPool(BUNDLED_CONTENT, 'hu');
    expect(pool.length).toBeGreaterThan(570);
    const ps = buildMatchPuzzles(BUNDLED_CONTENT, DEFAULT_CONFIG, seededRng(1));
    expect(ps).toHaveLength(10);
    expect(ps.every((p) => (p.lang ?? 'hu') === 'hu')).toBe(true);
  });

  it('Classic más nyelven: a rendező a feladvány nyelvén, szólásnál nincs segítség', () => {
    const pool = classicPool(BUNDLED_CONTENT, 'de');
    const jaws = pool.find((p) => p.id === 'movie_jaws:de')!;
    expect(jaws.helper).toEqual({ label: 'Regie', value: 'Steven Spielberg' });
    expect(pool.find((p) => p.id === 'proverb_rome_wasnt_built_in_a_day:de')!.helper).toBeUndefined();
    expect(classicLanguages(BUNDLED_CONTENT)).toEqual(['hu', 'en', 'de', 'fr', 'es', 'it', 'pl']);
  });

  it('Babelgram: a nyelvek egyenletesen oszlanak el, saját nyelvű segítségek', () => {
    const cfg = validateConfig({ mode: 'babelgram', puzzleCount: 15, languages: ['en', 'fr', 'pl'] });
    const ps = buildMatchPuzzles(BUNDLED_CONTENT, cfg, seededRng(7));
    expect(ps).toHaveLength(15);
    const counts: Record<string, number> = {};
    for (const p of ps) counts[p.lang!] = (counts[p.lang!] ?? 0) + 1;
    expect(Object.keys(counts).sort()).toEqual(['en', 'fr', 'pl']);
    expect(Math.max(...Object.values(counts)) - Math.min(...Object.values(counts))).toBeLessThanOrEqual(1);
    for (const p of ps) {
      expect(p.helper).toBeUndefined();
      expect(p.localHelpers?.hu).toBeDefined();
      // Szólásnál a feladvány saját nyelvén nincs segítség (az a megfejtés lenne).
      if (p.category === 'PROVERB') expect(p.localHelpers?.[p.lang!]).toBeUndefined();
    }
  });

  it('Babelgram feladványnyelvű segítséggel: rendező a feladvány nyelvén, betűkkel nyílik', () => {
    const cfg = validateConfig({ mode: 'babelgram', helperMode: 'puzzle', categories: ['MOVIE'], languages: ['it'] });
    const ps = buildMatchPuzzles(BUNDLED_CONTENT, cfg, seededRng(3));
    expect(ps.every((p) => p.lang === 'it' && p.helper?.label === 'Regia' && !p.localHelpers)).toBe(true);
  });
});

describe('játszható kategóriák', () => {
  it('a ritka kategóriák (pl. egyetlen idézet) nem kerülnek a játékba', async () => {
    const { BUNDLED_CONTENT, categoryAvailability, classicPool } = await import('../src/index');
    const av = categoryAvailability(BUNDLED_CONTENT);
    expect(av.classic.hu).toEqual(['MOVIE', 'PROVERB']);
    expect(av.babel).toEqual(['MOVIE', 'PROVERB']);
    expect(classicPool(BUNDLED_CONTENT, 'hu').some((p) => p.category === 'QUOTE')).toBe(false);
  });
});
