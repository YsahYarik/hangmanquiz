import { describe, expect, it } from 'vitest';
import {
  createMatch,
  joinPlayer,
  openTick,
  publicView,
  resolveTick,
  seededRng,
  startMatch,
  submitPick,
  validateConfig,
  EngineError,
  type Puzzle,
  type ScoreTable,
} from '../src/index';

const flat = (letters: string[], v = 1): ScoreTable => ({ version: 't', scores: Object.fromEntries(letters.map((c) => [c, v])) });
const AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const TABLES = { fr: flat(AZ, 2), hu: flat([...AZ, 'Á', 'É', 'Í', 'Ó', 'Ö', 'Ő', 'Ú', 'Ü', 'Ű']), pl: flat([...AZ, 'Ą', 'Ć', 'Ę', 'Ł', 'Ń', 'Ó', 'Ś', 'Ź', 'Ż']) };

// „Paris ne s'est pas fait en un jour” – francia feladvány, saját nyelvű segítséggel.
const ROME: Puzzle = {
  id: 'proverb_rome',
  category: 'PROVERB',
  lang: 'fr',
  text: 'Élève',
  localHelpers: {
    hu: { label: 'A te nyelveden', value: 'Nem egy nap alatt épült Róma' },
    pl: { label: 'W twoim języku', value: 'Nie od razu Kraków zbudowano' },
  },
};

function setup(puzzle: Puzzle = ROME) {
  const s = createMatch({
    host: { id: 'a', name: 'Anna', avatar: 'fox', lang: 'hu' },
    scoreTables: TABLES,
    contentVersion: 't',
    config: { mode: 'babelgram', languages: ['fr', 'hu', 'pl'] },
  });
  joinPlayer(s, { id: 'b', name: 'Bartek', avatar: 'owl', lang: 'pl' });
  startMatch(s, 'a', [puzzle]);
  openTick(s);
  return s;
}

describe('Babelgram motor', () => {
  it('francia ékezet: E tipp minden E/É/È helyet felfed, eredeti alakban', () => {
    const s = setup();
    expect(submitPick(s, 'a', 'e', s.tickNo)).toBe('E');
    submitPick(s, 'b', 'L', s.tickNo);
    resolveTick(s, seededRng(1));
    const v = publicView(s, 'a');
    expect(v.puzzle!.lang).toBe('fr');
    expect(v.puzzle!.mask.map((c) => c.char ?? '_').join('')).toBe('ÉLÈ_E');
    // E háromszor szerepel, francia pont 2 → 6
    expect(v.players.find((p) => p.id === 'a')!.score).toBe(6);
  });

  it('a feladvány ábécéjén kívüli betű nem tippelhető', () => {
    const s = setup();
    expect(() => submitPick(s, 'a', 'Ł', s.tickNo)).toThrow(EngineError);
    expect(() => submitPick(s, 'a', 'Ñ', s.tickNo)).not.toThrow(); // ékezetes alak az alapbetűre vonódik (N)
  });

  it('saját nyelvű segítség: mindenki a saját nyelvén, arányosan nyílik', () => {
    const s = setup();
    const before = publicView(s, 'a').puzzle!;
    expect(before.helper!.lang).toBe('hu');
    expect(before.helper!.mask.every((c) => c.kind !== 'letter' || c.char === null)).toBe(true);
    expect(publicView(s, 'b').puzzle!.helper!.lang).toBe('pl');

    submitPick(s, 'a', 'E', s.tickNo);
    submitPick(s, 'b', 'L', s.tickNo);
    resolveTick(s, seededRng(1));
    // 5 betűből 4 felfedett → a segítség betűinek 80%-a nyílik (lefelé kerekítve)
    const h = publicView(s, 'a').puzzle!.helper!;
    const letters = h.mask.filter((c) => c.kind === 'letter');
    const open = letters.filter((c) => c.char !== null).length;
    expect(open).toBe(Math.floor(letters.length * 0.8));
    // Ugyanaz a nyelv ugyanazt látja
    joinPlayer(s, { id: 'c', name: 'Csaba', avatar: 'cat', lang: 'hu' });
    expect(publicView(s, 'c').puzzle!.helper!.mask).toEqual(h.mask);
  });

  it('a segítség betűire tippelve nincs „csak a segítségben” eset', () => {
    const s = setup();
    submitPick(s, 'a', 'R', s.tickNo); // R a magyar segítségben van (Róma), a feladványban nincs
    submitPick(s, 'b', 'E', s.tickNo);
    const r = resolveTick(s, seededRng(1));
    expect(r.outcomes.find((o) => o.playerId === 'a')!.helperOnly).toBe(false);
  });

  it('a kijelző a jelen lévő játékosok összes nyelvén kapja a segítséget', () => {
    const s = setup();
    const v = publicView(s, null);
    expect(v.puzzle!.helpers.map((h) => h.lang)).toEqual(['hu', 'pl']);
  });

  it('a feladvány végén a segítség teljesen nyitott', () => {
    const s = setup();
    for (const ch of ['E', 'L', 'V']) {
      submitPick(s, 'a', ch, s.tickNo);
      submitPick(s, 'b', ch, s.tickNo);
      resolveTick(s, seededRng(1));
      if (s.phase !== 'reveal') break;
      openTick(s);
    }
    const h = publicView(s, 'b').puzzle!.helper!;
    expect(h.mask.every((c) => c.kind !== 'letter' || c.char !== null)).toBe(true);
  });

  it('konfiguráció: a nyelvkészlet nem lehet üres, ismeretlen nyelv nem adható', () => {
    expect(() => validateConfig({ languages: [] })).toThrow(EngineError);
    expect(() => validateConfig({ languages: ['xx' as never] })).toThrow(EngineError);
    expect(validateConfig({ languages: ['pl', 'hu', 'pl'] }).languages).toEqual(['hu', 'pl']);
  });
});
