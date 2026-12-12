import { AVATAR_IDS, NAME_MAX_LENGTH } from '@hq/protocol';

/**
 * Egyszerű trágárságszűrő játékos- és szobanevekhez. Szándékosan rövid alaplista;
 * a végleges listát a tartalomkezelésben kell karbantartani.
 */
const BLOCKED_STEMS = [
  'kurva', 'kurvá', 'fasz', 'pina', 'picsa', 'geci', 'buzi', 'szar', 'baszd', 'basz',
  'segg', 'köcsög', 'kocsog', 'cigany', 'cigány', 'nigger', 'neger', 'néger', 'zsidó', 'hitler',
  'fuck', 'shit', 'cunt', 'bitch', 'dick',
];

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's' };

function fold(s: string): string {
  return s
    .toLocaleLowerCase('hu-HU')
    .replace(/[013457@$]/g, (c) => LEET[c] ?? c)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z]/g, '');
}

const FOLDED = [...new Set(BLOCKED_STEMS.map(fold))];

export function isProfane(text: string): boolean {
  const f = fold(text);
  return FOLDED.some((stem) => f.includes(stem));
}

export type NameCheck = { ok: true; name: string } | { ok: false; reason: string };

export function checkName(raw: string): NameCheck {
  const name = raw.normalize('NFC').replace(/[\p{C}]/gu, '').replace(/\s+/g, ' ').trim();
  if (name.length < 1) return { ok: false, reason: 'Adj meg egy nevet.' };
  if ([...name].length > NAME_MAX_LENGTH) return { ok: false, reason: `Legfeljebb ${NAME_MAX_LENGTH} karakter lehet.` };
  if (isProfane(name)) return { ok: false, reason: 'Ez a név nem használható.' };
  return { ok: true, name };
}

export function checkAvatar(raw: string): string {
  return (AVATAR_IDS as readonly string[]).includes(raw) ? raw : 'fox';
}
