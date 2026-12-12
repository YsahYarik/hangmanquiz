import { describe, expect, it } from 'vitest';
import { HU_ALPHABET } from '@hq/engine';
import { BUNDLED_SEED, parseCsv, puzzlesFromCsv, validatePuzzles, validateScoreTable } from '../src/index';

describe('csv', () => {
  it('idézőjeles mezőket és beágyazott vesszőt kezel', () => {
    expect(parseCsv('a,"b, c","d ""e"""\n1,2,3\n')).toEqual([
      ['a', 'b, c', 'd "e"'],
      ['1', '2', '3'],
    ]);
  });
});

describe('import', () => {
  it('levágja a szóközöket és a címke kettőspontját', () => {
    const [p] = puzzlesFromCsv('Id,PuzzleType,PuzzleText,Helper type,Helper\np1,MOVIE,"  Gladiátor  ",Rendező:,Ridley Scott\n');
    expect(p).toEqual({ id: 'p1', category: 'MOVIE', text: 'Gladiátor', helper: { label: 'Rendező', value: 'Ridley Scott' } });
  });
});

describe('validator', () => {
  it('jelzi a félig kitöltött segítőt, az ismeretlen betűt és a duplikátumot', () => {
    const codes = validatePuzzles([
      { id: 'a', category: 'MOVIE', text: 'Amélie', helper: { label: 'Rendező', value: '' } },
      { id: 'b', category: 'MOVIE', text: 'Ça ira' },
      { id: 'c', category: 'MOVIE', text: 'amélie' },
      { id: 'd', category: 'XYZ', text: 'Valami' },
    ]).map((i) => `${i.puzzleId}:${i.code}`);
    expect(codes).toEqual(
      expect.arrayContaining(['a:half_helper', 'b:unknown_letter', 'c:duplicate_text', 'd:unknown_category']),
    );
  });
});

describe('beépített seed', () => {
  it('teljes pontozótáblát tartalmaz, W-vel', () => {
    expect(validateScoreTable(BUNDLED_SEED.scoreTable)).toEqual([]);
    expect(Object.keys(BUNDLED_SEED.scoreTable.scores)).toHaveLength(HU_ALPHABET.length);
    expect(BUNDLED_SEED.scoreTable.scores.W).toBe(8);
  });
  it('nincs benne hibás, duplikált vagy kényes feladvány', () => {
    const bad = validatePuzzles(BUNDLED_SEED.puzzles).filter(
      (i) => i.severity === 'error' || i.code === 'duplicate_text' || i.code === 'sensitive' ||
        (i.code === 'alternatives' && i.puzzleId !== 'puzzle_271'),
    );
    expect(bad).toEqual([]);
    expect(BUNDLED_SEED.puzzles.length).toBeGreaterThan(500);
  });
});
