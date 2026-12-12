import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from './theme';

/** Magyar billentyűkiosztás mind a 35 tippelhető betűvel. */
export const HU_KEY_ROWS = [
  ['Ö', 'Ü', 'Ó'],
  ['Q', 'W', 'E', 'R', 'T', 'Z', 'U', 'I', 'O', 'P', 'Ő', 'Ú'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'É', 'Á', 'Ű'],
  ['Í', 'Y', 'X', 'C', 'V', 'B', 'N', 'M'],
];

export function Keyboard(props: {
  width: number;
  used: readonly string[];
  /** Felhasznált betűk, amelyek szerepelnek a feladványban. */
  hits: ReadonlySet<string>;
  selected: string | null;
  pending: boolean;
  disabled: boolean;
  onPick: (ch: string) => void;
}) {
  const gap = 5;
  const key = Math.min(46, (props.width - gap * 13) / 12);
  const used = new Set(props.used);
  return (
    <View style={{ gap, alignItems: 'center' }}>
      {HU_KEY_ROWS.map((row, i) => (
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
                    height: key * 1.25,
                    backgroundColor: bg,
                    opacity: props.disabled && !isSel ? 0.45 : isUsed ? 0.55 : 1,
                    borderColor: isSel ? colors.dark : colors.line,
                    borderStyle: isSel && props.pending ? 'dashed' : 'solid',
                  },
                  pressed && { transform: [{ scale: 0.94 }] },
                ]}
              >
                <Text style={[styles.label, { fontSize: key * 0.48, color: isSel ? colors.white : colors.dark }]}>{ch}</Text>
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
});
