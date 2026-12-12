import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import type { Toast } from '../net/connection';
import { colors, radius } from './theme';

export function TimerBar({ remaining, total }: { remaining: number; total: number }) {
  const frac = total > 0 ? Math.max(0, Math.min(1, remaining / total)) : 0;
  const urgent = remaining < 3000;
  return (
    <View style={styles.timerTrack}>
      <View style={[styles.timerFill, { width: `${frac * 100}%`, backgroundColor: urgent ? colors.red : colors.teal }]} />
    </View>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Toasts({ toasts }: { toasts: Toast[] }) {
  if (!toasts.length) return null;
  return (
    <View pointerEvents="none" style={styles.toasts}>
      {toasts.map((t) => (
        <View key={t.id} style={[styles.toast, t.kind === 'error' && { backgroundColor: colors.red }]}>
          <Text style={{ color: colors.white, fontWeight: '600' }}>{t.message}</Text>
        </View>
      ))}
    </View>
  );
}

export function StatusBanner({ status }: { status: string }) {
  if (status === 'online') return null;
  const text =
    status === 'outdated' ? 'Az alkalmazás elavult. Frissítsd a legújabb verzióra.'
    : status === 'connecting' ? 'Kapcsolódás a szerverhez…'
    : 'Nincs kapcsolat. Újrapróbálkozás…';
  return (
    <View style={styles.banner}>
      <Text style={{ color: colors.white, fontWeight: '600', textAlign: 'center' }}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  timerTrack: { height: 8, borderRadius: 4, backgroundColor: colors.creamDark, overflow: 'hidden', width: '100%' },
  timerFill: { height: '100%', borderRadius: 4 },
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.l,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.line,
    gap: 10,
  },
  toasts: { position: 'absolute', top: 12, left: 12, right: 12, alignItems: 'center', gap: 6, zIndex: 10 },
  toast: { backgroundColor: colors.dark, paddingVertical: 10, paddingHorizontal: 16, borderRadius: radius.m, maxWidth: 520 },
  banner: { backgroundColor: colors.muted, padding: 6 },
});
