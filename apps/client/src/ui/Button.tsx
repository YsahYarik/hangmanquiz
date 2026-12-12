import { Pressable, StyleSheet, Text, type ViewStyle } from 'react-native';
import { colors, radius } from './theme';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button(props: {
  title: string;
  onPress: () => void;
  variant?: Variant;
  disabled?: boolean;
  style?: ViewStyle;
  testID?: string;
}) {
  const v = props.variant ?? 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      testID={props.testID}
      disabled={props.disabled}
      onPress={props.onPress}
      style={({ pressed }) => [
        styles.base,
        styles[v],
        props.disabled && styles.disabled,
        pressed && { opacity: 0.8 },
        props.style,
      ]}
    >
      <Text style={[styles.text, v !== 'primary' && v !== 'danger' && { color: colors.teal }]}>{props.title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    paddingVertical: 13,
    paddingHorizontal: 18,
    borderRadius: radius.m,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: { backgroundColor: colors.teal },
  secondary: { backgroundColor: colors.white, borderWidth: 2, borderColor: colors.teal },
  ghost: { backgroundColor: 'transparent' },
  danger: { backgroundColor: colors.red },
  disabled: { opacity: 0.4 },
  text: { color: colors.white, fontSize: 16, fontWeight: '700' },
});
