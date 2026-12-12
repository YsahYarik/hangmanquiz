import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LANGUAGES } from '@hq/engine';
import type { RoomSnapshot } from '@hq/protocol';
import { avatarEmoji } from '@hq/protocol';
import type { ClientState } from '../net/connection';
import { connection } from '../net/connection';
import { useRemaining } from '../net/useGame';
import { Button } from '../ui/Button';
import { Card } from '../ui/Common';
import { PuzzleBoard } from '../ui/PuzzleBoard';
import { categoryLabel, colors, font } from '../ui/theme';

const REASON: Record<string, string> = {
  solved: 'Megfejtve!',
  all_out: 'Mindenkinek elfogyott az élete.',
  tick_limit: 'Elfogyott a körök száma.',
};

export function RoundEndView({ room, game, onLeave }: { room: RoomSnapshot; game: ClientState; onLeave: () => void }) {
  const s = room.state;
  const { width } = useWindowDimensions();
  const w = Math.min(width, 640) - 56;
  const remaining = useRemaining(room.phaseEndsAt, game.clockOffset);
  const isHost = s.you?.playerId === s.hostId;
  const paused = s.phase === 'paused';
  const roundScores = new Map(s.players.map((p) => [p.id, p.roundScore]));

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={[font.title, { textAlign: 'center' }]}>{paused ? 'Szünet' : REASON[s.lastRoundEnd ?? ''] ?? ''}</Text>
      <Text style={[font.small, { textAlign: 'center' }]}>
        {s.config.mode === 'babelgram' && s.puzzle ? `${LANGUAGES[s.puzzle.lang].flag} ${LANGUAGES[s.puzzle.lang].name} · ` : ''}
        {s.roundIndex + 1}/{s.puzzleCount}. feladvány · {categoryLabel(s.puzzle?.category ?? '')}
      </Text>
      {s.puzzle && (
        <Card style={{ alignItems: 'center' }}>
          <PuzzleBoard mask={s.puzzle.mask} width={w} maxTile={40} />
          {s.puzzle.helper && (
            <Text style={[font.body, { color: colors.teal, fontWeight: '700' }]}>
              {s.puzzle.helper.label}: {s.puzzle.helper.mask.map((c) => c.char ?? '_').join('')}
            </Text>
          )}
        </Card>
      )}
      <Card>
        <Text style={font.h2}>Állás</Text>
        {s.standings.map((st) => (
          <View key={st.playerId} style={styles.row}>
            <Text style={styles.rank}>{st.rank}.</Text>
            <Text style={{ fontSize: 22 }}>{avatarEmoji(st.avatar)}</Text>
            <Text style={[font.body, { flex: 1, fontWeight: st.playerId === s.you?.playerId ? '800' : '500' }]}>{st.name}</Text>
            <Text style={{ color: colors.teal, fontWeight: '700' }}>+{roundScores.get(st.playerId) ?? 0}</Text>
            <Text style={styles.score}>{st.score}</Text>
          </View>
        ))}
      </Card>
      {paused ? (
        isHost ? (
          <Button title="Folytatás" onPress={() => connection.send({ t: 'resume' })} />
        ) : (
          <Text style={[font.body, { textAlign: 'center' }]}>A szervező szünetet tart.</Text>
        )
      ) : (
        <Text style={[font.body, { textAlign: 'center' }]}>
          {s.pauseRequested ? 'Szünet következik' : 'Következő feladvány'} {Math.ceil(remaining / 1000)} mp múlva…
        </Text>
      )}
      {isHost && <Button title="Meccs lezárása" variant="ghost" onPress={() => connection.send({ t: 'close_room' })} />}
      <Button title="Kilépés" variant="ghost" onPress={onLeave} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 12, maxWidth: 640, width: '100%', alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  rank: { width: 28, fontWeight: '800', color: colors.muted },
  score: { width: 56, textAlign: 'right', fontWeight: '900', fontSize: 18, color: colors.dark },
});
