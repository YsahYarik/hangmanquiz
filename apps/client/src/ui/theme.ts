export const colors = {
  cream: '#FBF6EA',
  creamDark: '#F1E8D3',
  teal: '#127A6A',
  tealLight: '#D7EEEA',
  yellow: '#F6C343',
  yellowDark: '#D9A21E',
  dark: '#10233A',
  muted: '#6B7686',
  red: '#C8473B',
  redLight: '#F6DAD6',
  white: '#FFFFFF',
  line: '#E2D8C2',
};

export const radius = { s: 6, m: 10, l: 16 };

export const font = {
  title: { fontSize: 28, fontWeight: '800' as const, color: colors.dark },
  h2: { fontSize: 20, fontWeight: '700' as const, color: colors.dark },
  body: { fontSize: 16, color: colors.dark },
  small: { fontSize: 13, color: colors.muted },
};

export const CATEGORY_LABELS: Record<string, string> = {
  MOVIE: 'Film',
  PROVERB: 'Szólás',
  QUOTE: 'Idézet',
  COUNTRY: 'Ország',
  PERSON: 'Híres ember',
  CHARACTER: 'Kitalált karakter',
  BOOK: 'Könyv',
};

export const categoryLabel = (c: string) => CATEGORY_LABELS[c] ?? c;
