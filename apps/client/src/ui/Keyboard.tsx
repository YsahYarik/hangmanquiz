import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from './theme';

/** A feladvány nyelvének billentyűzete (a sorokat a nyelvdefiníció adja). */
export function Keyboard(props: {
  rows: readonly (readonly string[])[];
  width: number;
  used: readonly string[];
  /** Felhasznált betűk, amelyek szerepelnek a feladványban. */
  hits: ReadonlySet<string>;
  selected: string | null;
  pending: boolean;
  disabled: boolean;
  onPick: (ch: string) => void;
  /** Betűpontok: a billentyű sarkában látszanak. */
  scores?: Record<string, number>;
  /** Legfeljebb ekkora lehet a billentyűzet magassága (fekvő nézet). */
  maxHeight?: number;
}) {
  const gap = 5;
  const longest = Math.max(...props.rows.map((r) => r.length));
  const n = props.rows.length;
  const key = Math.min(46, (props.width - gap * (longest + 1)) / longest);
  // Fekvő nézetben laposabb billentyűk, hogy a feladványnak maradjon hely.
  const keyH = props.maxHeight ? Math.min(key * 1.25, (props.maxHeight - gap * (n - 1)) / n) : key * 1.25;
  const used = new Set(props.used);
  return (
    <View style={{ gap, alignItems: 'center' }}>
      {props.rows.map((row, i) => (
        <View key={i} style={{ flexDirection: 'row', gap }}>
          {row.map((ch) => {
            const isUsed = used.has(ch);
            const isSel = props.selected === ch;
            const bg = isSel ? colors.teal
              : isUsed ? (props.hits.has(ch) ? colors.tealLight : colors.redLight)
              : colors.white;
            return (
              <Pressable
                key={ch}
                testID={`key-${ch}`}
                accessibilityRole="button"
                accessibilityLabel={ch}
                disabled={props.disabled || isUsed}
                onPress={() => props.onPick(ch)}
                style={({ pressed }) => [
                  styles.key,
                  {
                    width: key,
                    height: keyH,
                    backgroundColor: bg,
                    opacity: props.disabled && !isSel ? 0.45 : isUsed ? 0.55 : 1,
                    borderColor: isSel ? colors.dark : colors.line,
                    borderStyle: isSel && props.pending ? 'dashed' : 'solid',
                  },
                  pressed && { transform: [{ scale: 0.94 }] },
                ]}
              >
                <Text style={[styles.label, { fontSize: Math.min(key * 0.48, keyH * 0.5), color: isSel ? colors.white : colors.dark }]}>{ch}</Text>
                {props.scores?.[ch] !== undefined && (
                  <Text style={[styles.score, { fontSize: Math.max(8, Math.min(key, keyH) * 0.24), color: isSel ? colors.white : colors.muted }]}>
                    {props.scores[ch]}
                  </Text>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  key: { borderRadius: 7, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  label: { fontWeight: '800' },
  score: { position: 'absolute', right: 3, bottom: 1, fontWeight: '700' },
});
