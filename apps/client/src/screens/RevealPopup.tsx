import { StyleSheet, Text, View } from 'react-native';
import type { PublicState, TickOutcome } from '@hq/engine';
import { avatarEmoji } from '@hq/protocol';
import { TimerBar } from '../ui/Common';
import { colors, font } from '../ui/theme';

function outcomeText(o: TickOutcome): string {
  if (o.pick === null) return 'nem tippelt · −1♥';
  if (o.hit) return `+${o.points} pont`;
  if (o.helperOnly) return 'csak a segítségben · −1♥';
  return 'nincs benne · −1♥';
}

/** Két tippkör között: ki mit tippelt és mennyit kapott érte. */
export function RevealPopup({ s, remaining, total }: { s: PublicState; remaining: number; total: number }) {
  const tick = s.lastTick;
  if (!tick) return null;
  const byId = new Map(s.players.map((p) => [p.id, p]));
  const rows = [...tick.outcomes].sort((a, b) => b.points - a.points || (byId.get(a.playerId)?.name ?? '').localeCompare(byId.get(b.playerId)?.name ?? ''));
  return (
    <View testID="reveal-popup" style={styles.sheet}>
      <View style={styles.head}>
        <Text style={font.h2}>{tick.tickNo}. kör</Text>
        <Text style={styles.revealed}>
          {tick.newChars.length ? `Felfedve: ${tick.newChars.join(', ')}` : 'Nincs új betű'}
        </Text>
      </View>
      <View style={{ gap: 4 }}>
        {rows.map((o) => {
          const p = byId.get(o.playerId);
          if (!p) return null;
          const me = p.id === s.you?.playerId;
          return (
            <View key={o.playerId} style={[styles.row, me && styles.rowMe]}>
              <Text style={{ fontSize: 20 }}>{avatarEmoji(p.avatar)}</Text>
              <Text style={[styles.name, me && { fontWeight: '900' }]} numberOfLines={1}>{p.name}</Text>
              <View style={[styles.badge, { backgroundColor: o.pick === null ? colors.creamDark : o.hit ? colors.tealLight : colors.redLight }]}>
                <Text style={styles.badgeChar}>{o.pick ?? '–'}</Text>
              </View>
              <Text style={[styles.result, { color: o.hit ? colors.teal : colors.red }]}>{outcomeText(o)}</Text>
            </View>
          );
        })}
      </View>
      <TimerBar remaining={remaining} total={total} />
      <Text style={[font.small, { textAlign: 'center' }]}>Következő kör {Math.ceil(remaining / 1000)} mp múlva</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    backgroundColor: colors.white, borderTopLeftRadius: 18, borderTopRightRadius: 18,
    padding: 16, gap: 10, borderWidth: 1, borderColor: colors.line,
    shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 12, elevation: 8,
    maxWidth: 640, width: '100%', alignSelf: 'center',
  },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  revealed: { fontWeight: '800', color: colors.teal },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4, paddingHorizontal: 6, borderRadius: 8 },
  rowMe: { backgroundColor: colors.cream },
  name: { flex: 1, fontWeight: '700', color: colors.dark, fontSize: 16 },
  badge: { width: 34, height: 34, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  badgeChar: { fontWeight: '900', fontSize: 18, color: colors.dark },
  result: { width: 150, textAlign: 'right', fontWeight: '800' },
});
