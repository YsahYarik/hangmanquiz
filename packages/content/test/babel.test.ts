import { describe, expect, it } from 'vitest';
import { BABELGRAM_LANGS, LANGUAGES } from '@hq/engine';
import sample from '../data/babel/concepts.json' with { type: 'json' };
import scores from '../data/scores/letter_scores.json' with { type: 'json' };
import { coverage, validateConcepts, type ConceptBundle } from '../src/babel';

const bundle = sample as unknown as ConceptBundle;

describe('Babelgram mintaadatbázis', () => {
  it('nincs benne hiba', () => {
    expect(validateConcepts(bundle).filter((i) => i.severity === 'error')).toEqual([]);
  });
  it('10 film és 10 szólás, a filmek minden nyelven megvannak', () => {
    expect(bundle.concepts.filter((c) => c.category === 'MOVIE')).toHaveLength(10);
    expect(bundle.concepts.filter((c) => c.category === 'PROVERB')).toHaveLength(10);
    const cov = coverage(bundle);
    for (const l of BABELGRAM_LANGS) expect(cov[l]).toBeGreaterThanOrEqual(19);
  });
  it('a hiányzó helyi megfelelő kimarad (spanyol „túl sok szakács”)', () => {
    const c = bundle.concepts.find((x) => x.id === 'proverb_too_many_cooks_spoil_the_broth')!;
    expect(c.variants.es).toBeUndefined();
  });
  it('minden nyelvhez teljes betűponttábla tartozik', () => {
    const table = scores as Record<string, { scores: Record<string, number> }>;
    for (const l of BABELGRAM_LANGS) {
      const s = table[l]!.scores;
      expect(Object.keys(s).sort()).toEqual([...LANGUAGES[l].alphabet].sort());
      for (const v of Object.values(s)) expect(v).toBeGreaterThanOrEqual(1);
    }
  });
  it('jelzi a nem tippelhető karaktert és a ligatúrát', () => {
    const bad: ConceptBundle = {
      contentVersion: 't',
      helperLabels: bundle.helperLabels,
      concepts: [{ id: 'x', category: 'MOVIE', variants: { de: { text: 'Łódź' }, fr: { text: 'Œdipe roi' } }, status: 'draft', verify: [] }],
    };
    const msgs = validateConcepts(bad).map((i) => `${i.lang}:${i.message}`);
    expect(msgs.some((m) => m.startsWith('de:Nem tippelhető'))).toBe(true);
    expect(msgs.some((m) => m.startsWith('fr:Nem tippelhető'))).toBe(true);
  });
});
