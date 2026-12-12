import { StyleSheet, Text, View } from 'react-native';
import type { MaskCell } from '@hq/engine';
import { colors } from './theme';

/** Szavakra bontás, hogy a sortörés ne vágjon ketté szót. */
function words(mask: MaskCell[]): MaskCell[][] {
  const out: MaskCell[][] = [[]];
  for (const c of mask) {
    if (c.kind === 'fixed' && c.char === ' ') {
      if (out[out.length - 1]!.length) out.push([]);
    } else out[out.length - 1]!.push(c);
  }
  return out.filter((w) => w.length > 0);
}

/**
 * Feladványtábla sárga lapkákkal. A lapkaméretet a rendelkezésre álló szélességből
 * és a leghosszabb szóból számoljuk.
 */
export function PuzzleBoard(props: {
  mask: MaskCell[];
  width: number;
  maxTile?: number;
  /** Frissen felfedett betűk kiemelése. */
  highlight?: readonly string[];
  variant?: 'main' | 'helper' | 'preview';
}) {
  const ws = words(props.mask);
  const longest = Math.max(1, ...ws.map((w) => w.length));
  const total = props.mask.length;
  const variant = props.variant ?? 'main';
  const gap = variant === 'preview' ? 2 : 4;
  // Becsült sorszám alapján: hosszabb szövegnél kisebb lapka.
  const byWidth = (props.width - gap * 2) / longest - gap;
  const byArea = Math.sqrt((props.width * props.width * 0.45) / Math.max(total, 1));
  const tile = Math.max(12, Math.min(props.maxTile ?? 52, byWidth, byArea));
  const hl = new Set(props.highlight ?? []);

  return (
    <View style={[styles.wrap, { gap: gap * 2, rowGap: gap * 2 }]}>
      {ws.map((w, wi) => (
        <View key={wi} style={[styles.word, { gap }]}>
          {w.map((c, ci) => {
            if (c.kind === 'fixed') {
              return (
                <Text key={ci} style={[styles.fixed, { fontSize: tile * 0.7, lineHeight: tile * 1.1, color: variant === 'helper' ? colors.teal : colors.dark }]}>
                  {c.char}
                </Text>
              );
            }
            const shown = c.char !== null;
            const fresh = shown && hl.has(c.char!);
            return (
              <View
                key={ci}
                style={[
                  styles.tile,
                  {
                    width: tile,
                    height: tile * 1.15,
                    borderRadius: Math.max(3, tile * 0.14),
                    backgroundColor:
                      variant === 'helper' ? (shown ? colors.tealLight : colors.white)
                      : variant === 'preview' ? colors.creamDark
                      : shown ? colors.yellow : colors.white,
                    borderColor: fresh ? colors.teal : variant === 'helper' ? colors.teal : colors.yellowDark,
                    borderWidth: fresh ? 3 : 1.5,
                  },
                ]}
              >
                {shown && (
                  <Text style={{ fontSize: tile * 0.62, fontWeight: '800', color: colors.dark }}>{c.char}</Text>
                )}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center' },
  word: { flexDirection: 'row' },
  tile: { alignItems: 'center', justifyContent: 'center' },
  fixed: { fontWeight: '800', textAlign: 'center' },
});
