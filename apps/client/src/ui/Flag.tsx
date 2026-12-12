import { View, type ViewStyle } from 'react-native';
import type { LangCode } from '@hq/engine';

/**
 * Nyelvi zászlók saját rajzzal. Az emoji-zászló Windowson betűkódként („HU”) jelenik
 * meg, ezért egyszerű színsávokból rakjuk össze, így minden eszközön egyforma.
 */
type Stripes = { dir: 'row' | 'column'; colors: string[]; weights?: number[] };

const STRIPES: Partial<Record<LangCode, Stripes>> = {
  hu: { dir: 'column', colors: ['#CE2939', '#FFFFFF', '#477050'] },
  de: { dir: 'column', colors: ['#000000', '#DD0000', '#FFCE00'] },
  fr: { dir: 'row', colors: ['#0055A4', '#FFFFFF', '#EF4135'] },
  it: { dir: 'row', colors: ['#009246', '#FFFFFF', '#CE2B37'] },
  pl: { dir: 'column', colors: ['#FFFFFF', '#DC143C'] },
  es: { dir: 'column', colors: ['#AA151B', '#F1BF00', '#AA151B'], weights: [1, 2, 1] },
};

export function Flag({ lang, height = 14, style }: { lang: LangCode; height?: number; style?: ViewStyle }) {
  const width = Math.round(height * 1.5);
  const frame: ViewStyle = {
    width, height, borderRadius: Math.max(1, height * 0.12), overflow: 'hidden',
    borderWidth: 0.5, borderColor: 'rgba(0,0,0,0.25)',
  };
  if (lang === 'en') return <UnionFlag width={width} height={height} frame={frame} style={style} />;
  const st = STRIPES[lang];
  if (!st) return <View style={[frame, { backgroundColor: '#ccc' }, style]} />;
  return (
    <View style={[frame, { flexDirection: st.dir }, style]} accessibilityLabel={lang}>
      {st.colors.map((c, i) => (
        <View key={i} style={{ flex: st.weights?.[i] ?? 1, backgroundColor: c }} />
      ))}
    </View>
  );
}

/** Egyszerűsített brit zászló: kék alap, átlós és egyenes keresztek. */
function UnionFlag({ width, height, frame, style }: { width: number; height: number; frame: ViewStyle; style?: ViewStyle }) {
  const diag = Math.sqrt(width * width + height * height);
  const angle = (Math.atan2(height, width) * 180) / Math.PI;
  const bar = (thick: number, color: string, rotate: number): ViewStyle => ({
    position: 'absolute', width: diag, height: thick, backgroundColor: color,
    left: (width - diag) / 2, top: (height - thick) / 2, transform: [{ rotate: `${rotate}deg` }],
  });
  const t = height / 5;
  return (
    <View style={[frame, { backgroundColor: '#012169' }, style]} accessibilityLabel="en">
      <View style={bar(t, '#FFFFFF', angle)} />
      <View style={bar(t, '#FFFFFF', -angle)} />
      <View style={bar(t * 0.4, '#C8102E', angle)} />
      <View style={bar(t * 0.4, '#C8102E', -angle)} />
      <View style={{ position: 'absolute', left: 0, right: 0, top: (height - t * 1.6) / 2, height: t * 1.6, backgroundColor: '#FFFFFF' }} />
      <View style={{ position: 'absolute', top: 0, bottom: 0, left: (width - t * 1.6) / 2, width: t * 1.6, backgroundColor: '#FFFFFF' }} />
      <View style={{ position: 'absolute', left: 0, right: 0, top: (height - t) / 2, height: t, backgroundColor: '#C8102E' }} />
      <View style={{ position: 'absolute', top: 0, bottom: 0, left: (width - t) / 2, width: t, backgroundColor: '#C8102E' }} />
    </View>
  );
}

/** Zászló + szöveg egy sorban. */
export function FlagLabel({ lang, children, height = 14, gap = 6 }: { lang: LangCode; children: React.ReactNode; height?: number; gap?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap }}>
      <Flag lang={lang} height={height} />
      {children}
    </View>
  );
}
