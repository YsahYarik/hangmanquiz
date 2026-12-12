/**
 * Magyar karakterkészlet és normalizálás.
 *
 * Karaktermodell (handoff v1.1, 12. fejezet, tesztalap): karakterenkénti tippelés.
 * A többjegyű betűk (CS, GY, NY, SZ, TY, ZS, DZ, DZS, LY) karakterenként számítanak,
 * pl. GY = G és Y. Az ékezetes betűk külön karakterek: A ≠ Á, O ≠ Ó ≠ Ö ≠ Ő.
 */

export const HU_ALPHABET = [
  'A', 'Á', 'B', 'C', 'D', 'E', 'É', 'F', 'G', 'H', 'I', 'Í', 'J', 'K', 'L', 'M', 'N', 'O',
  'Ó', 'Ö', 'Ő', 'P', 'Q', 'R', 'S', 'T', 'U', 'Ú', 'Ü', 'Ű', 'V', 'W', 'X', 'Y', 'Z',
] as const;

export type HuChar = (typeof HU_ALPHABET)[number];

const ALPHABET_SET: ReadonlySet<string> = new Set(HU_ALPHABET);

/** Gyakori elírások: hullámos ékezet a hosszú magyar ékezet helyett. */
const FALLBACK_MAP: Record<string, string> = {
  'Õ': 'Ő',
  'Û': 'Ű',
  'Ô': 'Ő',
  'Ũ': 'Ű',
};

/** Egy karakter normalizált, nagybetűs formája (NFC). Nem betűre önmagát adja vissza. */
export function normalizeChar(ch: string): string {
  const upper = ch.normalize('NFC').toLocaleUpperCase('hu-HU');
  return FALLBACK_MAP[upper] ?? upper;
}

/** Igaz, ha a karakter a játékban tippelhető betű. */
export function isGuessable(ch: string): boolean {
  return ALPHABET_SET.has(normalizeChar(ch));
}

/** Egy szöveg karakterekre bontva, NFC normalizálás után. */
export function splitChars(text: string): string[] {
  return Array.from(text.normalize('NFC'));
}

/** Igaz, ha a karakter betű (bármely ábécéből). Az ismeretlen betűk ellenőrzéséhez. */
export function isLetter(ch: string): boolean {
  return /\p{L}/u.test(ch);
}
