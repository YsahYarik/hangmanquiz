import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { LANGUAGES } from '@hq/engine';
import type { RoomSnapshot } from '@hq/protocol';
import { avatarEmoji } from '@hq/protocol';
import type { ClientState } from '../net/connection';
import { connection } from '../net/connection';
import { useRemaining } from '../net/useGame';
import { Button } from '../ui/Button';
import { chime } from '../ui/sound';
import { Flag } from '../ui/Flag';
import { categoryLabel, colors, font } from '../ui/theme';

const REASON: Record<string, string> = {
  solved: 'Megfejtve!',
  all_out: 'Mindenkinek elfogyott az élete.',
  tick_limit: 'Elfogyott a körök száma.',
};

/** Az utolsó ennyi ms-ban figyelmeztetünk (hang, villogó gomb, visszaszámlálás). */
const NUDGE_MS = 10_000;

/**
 * Feladványok közötti felugró ablak: megfejtés, állás és a feladványon szerzett pontok.
 * A „Jöhet az új feladvány” gombbal zárul; ha mindenki megnyomta, azonnal indul a következő.
 */
export function RoundEndView({ room, game, onLeave }: { room: RoomSnapshot; game: ClientState; onLeave: () => void }) {
  const s = room.state;
  const remaining = useRemaining(room.phaseEndsAt, game.clockOffset);
  const meId = s.you?.playerId ?? null;
  const isHost = meId === s.hostId;
  const paused = s.phase === 'paused';
  const roundScores = new Map(s.players.map((p) => [p.id, p.roundScore]));
  const me = s.players.find((p) => p.id === meId);
  const present = s.players.filter((p) => p.presence === 'connected');
  const readyCount = present.filter((p) => p.readyNext).length;
  const nudging = !paused && room.phaseEndsAt !== null && remaining > 0 && remaining <= NUDGE_MS;

  // A figyelmeztetés kezdetén egyszer megszólal a csengő (ha még nem nyomtuk meg).
  const chimed = useRef(false);
  useEffect(() => {
    if (nudging && !me?.readyNext && !chimed.current) {
      chimed.current = true;
      chime();
    }
  }, [nudging, me?.readyNext]);

  // Villogó gomb a figyelmeztetés alatt.
  const [blink, setBlink] = useState(false);
  useEffect(() => {
    if (!nudging || me?.readyNext) return;
    const t = setInterval(() => setBlink((b) => !b), 450);
    return () => clearInterval(t);
  }, [nudging, me?.readyNext]);

  const solution = s.puzzle?.mask.map((c) => c.char ?? '_').join('') ?? '';
  const helper = s.puzzle?.helper;

  return (
    <View style={styles.backdrop}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View testID="round-end-popup" style={styles.card}>
          <Text style={[font.title, { textAlign: 'center' }]}>{paused ? 'Szünet' : REASON[s.lastRoundEnd ?? ''] ?? ''}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            {s.config.mode === 'babelgram' && s.puzzle && <Flag lang={s.puzzle.lang} height={12} />}
            <Text style={font.small}>
              {s.config.mode === 'babelgram' && s.puzzle ? `${LANGUAGES[s.puzzle.lang].name} · ` : ''}
              {s.roundIndex + 1}/{s.puzzleCount}. feladvány · {categoryLabel(s.puzzle?.category ?? '')}
            </Text>
          </View>
          <Text style={styles.solution}>{solution}</Text>
          {helper && (
            <Text style={styles.helper}>
              {helper.label}: {helper.mask.map((c) => c.char ?? '_').join('')}
            </Text>
          )}

          <View style={styles.tableHead}>
            <Text style={[styles.th, { flex: 1 }]}>Állás</Text>
            <Text style={[styles.th, { width: 64, textAlign: 'right' }]}>Ebben</Text>
            <Text style={[styles.th, { width: 56, textAlign: 'right' }]}>Össz.</Text>
          </View>
          {s.standings.map((st) => {
            const p = s.players.find((x) => x.id === st.playerId);
            const mine = st.playerId === meId;
            return (
              <View key={st.playerId} style={[styles.row, mine && styles.rowMe]}>
                <Text style={styles.rank}>{st.rank}.</Text>
                <Text style={{ fontSize: 22 }}>{avatarEmoji(st.avatar)}</Text>
                <Text style={[font.body, { flex: 1, fontWeight: mine ? '800' : '500' }]} numberOfLines={1}>
                  {st.name}
                  {p?.readyNext ? <Text style={{ color: colors.teal }}> ✓</Text> : null}
                </Text>
                <Text style={styles.gain}>+{roundScores.get(st.playerId) ?? 0}</Text>
                <Text style={styles.score}>{st.score}</Text>
              </View>
            );
          })}

          {paused ? (
            isHost ? (
              <Button title="Folytatás" onPress={() => connection.send({ t: 'resume' })} />
            ) : (
              <Text style={[font.body, { textAlign: 'center' }]}>A szervező szünetet tart.</Text>
            )
          ) : me && !me.readyNext ? (
            <View style={[styles.cta, nudging && blink && styles.ctaBlink]}>
              <Button testID="ready-next" title={s.pauseRequested ? 'Mehet (szünet következik)' : 'Jöhet az új feladvány'} onPress={() => connection.send({ t: 'ready_next' })} />
            </View>
          ) : (
            <Text style={[font.body, { textAlign: 'center' }]}>
              Várakozás a többiekre… ({readyCount}/{present.length})
            </Text>
          )}
          {nudging && (
            <Text testID="auto-next" style={styles.nudge}>
              Automatikus továbblépés {Math.ceil(remaining / 1000)} mp múlva
            </Text>
          )}
          <View style={styles.links}>
            {isHost && <Button title="Meccs lezárása" variant="ghost" onPress={() => connection.send({ t: 'close_room' })} />}
            <Button title="Kilépés" variant="ghost" onPress={onLeave} />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(20,30,40,0.55)' },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 16 },
  card: {
    backgroundColor: colors.white, borderRadius: 18, padding: 18, gap: 8,
    maxWidth: 520, width: '100%', alignSelf: 'center',
  },
  solution: { fontSize: 20, fontWeight: '900', color: colors.dark, textAlign: 'center', letterSpacing: 1, marginTop: 4 },
  helper: { color: colors.teal, fontWeight: '700', textAlign: 'center' },
  tableHead: { flexDirection: 'row', marginTop: 8, paddingHorizontal: 6 },
  th: { fontSize: 12, fontWeight: '800', color: colors.muted, textTransform: 'uppercase' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4, paddingHorizontal: 6, borderRadius: 8 },
  rowMe: { backgroundColor: colors.cream },
  rank: { width: 26, fontWeight: '800', color: colors.muted },
  gain: { width: 64, textAlign: 'right', color: colors.teal, fontWeight: '800' },
  score: { width: 56, textAlign: 'right', fontWeight: '900', fontSize: 18, color: colors.dark },
  cta: { borderRadius: 14, padding: 3, marginTop: 6 },
  ctaBlink: { backgroundColor: colors.yellow },
  nudge: { textAlign: 'center', fontWeight: '800', color: colors.red },
  links: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
});
