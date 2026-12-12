import { describe, expect, it } from 'vitest';
import { foldChar, LANGUAGES, BABELGRAM_LANGS } from '../src/index';

describe('nyelvek', () => {
  it('az önálló betűk külön maradnak, a mellékjelek összevonódnak', () => {
    expect(foldChar('hu', 'é')).toBe('É');
    expect(foldChar('fr', 'é')).toBe('E');
    expect(foldChar('fr', 'ç')).toBe('C');
    expect(foldChar('it', 'è')).toBe('E');
    expect(foldChar('es', 'ñ')).toBe('Ñ');
    expect(foldChar('es', 'á')).toBe('A');
    expect(foldChar('de', 'ä')).toBe('Ä');
    expect(foldChar('de', 'ß')).toBe('ẞ');
    expect(foldChar('pl', 'ł')).toBe('Ł');
    expect(foldChar('pl', 'ó')).toBe('Ó');
    expect(foldChar('en', 'é')).toBe('E');
  });
  it('írásjel és idegen írás nem tippelhető', () => {
    expect(foldChar('en', '!')).toBeNull();
    expect(foldChar('de', 'ł')).toBeNull();
    expect(foldChar('fr', 'Œ')).toBeNull();
  });
  it('a billentyűzet pontosan az ábécét tartalmazza', () => {
    for (const code of BABELGRAM_LANGS) {
      const l = LANGUAGES[code];
      expect([...l.keyboard.flat()].sort()).toEqual([...l.alphabet].sort());
    }
  });
});
