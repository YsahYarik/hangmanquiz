import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { PublicPlayer, TickResult } from '@hq/engine';
import { avatarEmoji } from '@hq/protocol';
import { colors, radius } from './theme';

export function Hearts({ lives, max }: { lives: number; max: number }) {
  return (
    <Text style={{ fontSize: 12, letterSpacing: 1 }}>
      {'♥'.repeat(Math.max(0, lives))}
      <Text style={{ color: colors.line }}>{'♥'.repeat(Math.max(0, max - lives))}</Text>
    </Text>
  );
}

/** Kompakt játékossáv játék közben: avatár, pont, élet, tippelt-e. */
export function PlayerStrip(props: {
  players: PublicPlayer[];
  meId: string | null;
  maxLives: number;
  lastTick: TickResult | null;
  showOutcome: boolean;
  large?: boolean;
}) {
  const outcome = new Map((props.lastTick?.outcomes ?? []).map((o) => [o.playerId, o]));
  return (
    <View style={styles.strip}>
      {props.players.map((p) => {
        const o = props.showOutcome ? outcome.get(p.id) : undefined;
        const out = p.role === 'active' && p.lives <= 0;
        const away = p.presence !== 'connected';
        return (
          <View
            key={p.id}
            style={[
              styles.chip,
              props.large && styles.chipLarge,
              p.id === props.meId && { borderColor: colors.teal, borderWidth: 2 },
              (out || away) && { opacity: 0.5 },
            ]}
          >
            <Text style={{ fontSize: props.large ? 34 : 22 }}>{avatarEmoji(p.avatar)}</Text>
            <View style={{ flexShrink: 1 }}>
              <Text numberOfLines={1} style={[styles.name, props.large && { fontSize: 20 }]}>
                {p.isHost ? '★ ' : ''}{p.name}
              </Text>
              <Text style={[styles.score, props.large && { fontSize: 22 }]}>
                {p.score} p
                {o && o.points > 0 ? <Text style={{ color: colors.teal }}> +{o.points}</Text> : null}
                {o && o.livesDelta < 0 ? <Text style={{ color: colors.red }}> −1♥</Text> : null}
              </Text>
              {p.role === 'waiting' ? (
                <Text style={styles.small}>következőtől</Text>
              ) : away ? (
                <Text style={styles.small}>{p.presence === 'disconnected' ? 'kapcsolódik…' : 'kilépett'}</Text>
              ) : (
                <Hearts lives={p.lives} max={props.maxLives} />
              )}
            </View>
            {o && o.pick ? (
              <View style={[styles.pickBadge, { backgroundColor: o.hit ? colors.tealLight : colors.redLight }]}>
                <Text style={[styles.pickChar, props.large && { fontSize: 24 }]}>{o.pick}</Text>
              </View>
            ) : !props.showOutcome && p.hasPicked ? (
              <View style={styles.checkBadge} accessibilityLabel="tippelt">
                <Text style={styles.check}>✓</Text>
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

/** Lobby-lista eltávolítás gombbal (szervezőnek). */
export function LobbyList(props: {
  players: PublicPlayer[];
  meId: string | null;
  canRemove: boolean;
  onRemove: (id: string) => void;
}) {
  return (
    <View style={{ gap: 6 }}>
      {props.players.map((p) => (
        <View key={p.id} style={styles.row}>
          <Text style={{ fontSize: 26 }}>{avatarEmoji(p.avatar)}</Text>
          <Text style={[styles.name, { flex: 1, fontSize: 17 }]} numberOfLines={1}>
            {p.name}
            {p.id === props.meId ? ' (te)' : ''}
            {p.isHost ? '  ★ szervező' : ''}
            {p.presence === 'disconnected' ? '  · kapcsolódik…' : ''}
            {p.staysForNext ? '  · marad' : ''}
          </Text>
          {props.canRemove && p.id !== props.meId && (
            <Pressable onPress={() => props.onRemove(p.id)} accessibilityLabel={`${p.name} eltávolítása`}>
              <Text style={{ color: colors.red, fontWeight: '700' }}>Eltávolítás</Text>
            </Pressable>
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.white,
    borderRadius: radius.m,
    borderWidth: 1,
    borderColor: colors.line,
    paddingVertical: 4,
    paddingHorizontal: 8,
    minWidth: 104,
    maxWidth: 170,
  },
  chipLarge: { minWidth: 240, maxWidth: 320, paddingVertical: 10, paddingHorizontal: 14, gap: 12 },
  name: { fontWeight: '700', color: colors.dark, fontSize: 13 },
  score: { fontWeight: '800', color: colors.dark, fontSize: 14 },
  small: { fontSize: 11, color: colors.muted },
  checkBadge: { marginLeft: 'auto', width: 22, height: 22, borderRadius: 11, backgroundColor: colors.teal, alignItems: 'center', justifyContent: 'center' },
  check: { color: colors.white, fontWeight: '900', fontSize: 13 },
  pickBadge: { marginLeft: 'auto', minWidth: 26, paddingHorizontal: 4, height: 28, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  pickChar: { fontWeight: '900', fontSize: 16, color: colors.dark },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.white,
    borderRadius: radius.m,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.line,
  },
});
