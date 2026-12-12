import { useEffect, useMemo, useState } from 'react';
import { LANGUAGES } from '@hq/engine';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { avatarEmoji, normalizeRoomCode } from '@hq/protocol';
import { joinLink } from '../../config';
import { connection } from '../../net/connection';
import { useGame, useRemaining } from '../../net/useGame';
import { TimerBar } from '../../ui/Common';
import { PlayerStrip } from '../../ui/Players';
import { PuzzleBoard, tileSize } from '../../ui/PuzzleBoard';
import { Flag } from '../../ui/Flag';
import { categoryLabel, colors } from '../../ui/theme';

const W = 1920;
const H = 1080;

/** Közös kijelző (tévé, laptop): 1920×1080-ra tervezve, az ablakhoz skálázva. Tippbevitel nincs. */
export default function DisplayScreen() {
  const params = useLocalSearchParams<{ code: string }>();
  const code = normalizeRoomCode(params.code ?? '');
  const game = useGame();
  const { width, height } = useWindowDimensions();
  const scale = Math.min(width / W, height / H);

  useEffect(() => {
    if (game.status === 'online' && (game.code !== code || game.role !== 'display')) {
      connection.send({ t: 'watch_room', code });
    }
  }, [game.status, game.code, game.role, code]);

  const room = game.room?.code === code ? game.room : null;
  const remaining = useRemaining(room?.phaseEndsAt ?? null, game.clockOffset);
  const s = room?.state;

  // A segítség nyelvei 5 másodpercenként váltakoznak (Babelgram, saját nyelvű segítség).
  const [rot, setRot] = useState(0);
  const helperCount = s?.puzzle?.helpers.length ?? 0;
  useEffect(() => {
    if (helperCount < 2) return;
    const t = setInterval(() => setRot((r) => r + 1), 5000);
    return () => clearInterval(t);
  }, [helperCount]);
  const shownHelper = helperCount ? s!.puzzle!.helpers[rot % helperCount]! : null;

  const body = useMemo(() => {
    if (!room || !s) {
      return (
        <View style={styles.center}>
          <Text style={styles.huge}>{game.lastError?.code === 'room_not_found' ? 'Nincs ilyen szoba' : 'Kapcsolódás…'}</Text>
          <Text style={styles.sub}>{code}</Text>
        </View>
      );
    }
    if (s.phase === 'lobby' || s.phase === 'aborted') {
      return (
        <View style={styles.center}>
          <Text style={styles.brand}>BABELGRAM</Text>
          <Text style={styles.sub}>Csatlakozz: {joinLink(room.code)}</Text>
          <Text style={styles.code}>{room.code}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 24, justifyContent: 'center', maxWidth: 1600 }}>
            {s.players.map((p) => (
              <View key={p.id} style={{ alignItems: 'center', width: 180 }}>
                <Text style={{ fontSize: 80 }}>{avatarEmoji(p.avatar)}</Text>
                <Text style={styles.playerName} numberOfLines={1}>{p.name}</Text>
              </View>
            ))}
          </View>
          <Text style={styles.sub}>{s.phase === 'aborted' ? 'A meccs megszakadt.' : 'Várakozás a kezdésre…'}</Text>
        </View>
      );
    }
    if (s.phase === 'matchEnd') {
      return (
        <View style={styles.center}>
          <Text style={styles.huge}>{s.endReason === 'host_closed' ? 'A meccs lezárult' : 'Vége a bajnokságnak!'}</Text>
          {s.standings.slice(0, 8).map((st) => (
            <View key={st.playerId} style={[styles.standRow, s.winners.includes(st.playerId) && { backgroundColor: colors.yellow }]}>
              <Text style={styles.standRank}>{st.rank}.</Text>
              <Text style={{ fontSize: 56 }}>{avatarEmoji(st.avatar)}</Text>
              <Text style={[styles.playerName, { flex: 1, fontSize: 44, textAlign: 'left' }]}>{st.name}</Text>
              <Text style={styles.standScore}>{st.score}</Text>
            </View>
          ))}
          <Text style={styles.sub}>Új bajnokság ugyanitt: {room.code}</Text>
        </View>
      );
    }
    const roundOver = s.phase === 'roundEnd' || s.phase === 'paused';
    return (
      <View style={styles.game}>
        <View style={styles.left}>
          <View style={styles.topRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              {s.config.mode === 'babelgram' && s.puzzle && <Flag lang={s.puzzle.lang} height={26} />}
              <Text style={styles.meta}>
                {s.config.mode === 'babelgram' && s.puzzle ? `${LANGUAGES[s.puzzle.lang].name} · ` : ''}
                {s.roundIndex + 1}/{s.puzzleCount} · {categoryLabel(s.puzzle?.category ?? '')}
              </Text>
            </View>
            <Text style={styles.meta}>
              {s.phase === 'tick' ? `${Math.ceil(remaining / 1000)} mp`
                : s.phase === 'paused' ? 'SZÜNET'
                : roundOver ? `Eredmény · ${s.players.filter((p) => p.presence === 'connected' && p.readyNext).length}/${s.players.filter((p) => p.presence === 'connected').length} kész`
                : s.phase === 'prelude' ? 'Indul…' : ''}
              {s.pauseRequested && s.phase !== 'paused' ? ' · szünet következik' : ''}
            </Text>
          </View>
          <TimerBar remaining={s.phase === 'tick' ? remaining : 0} total={s.config.tickSeconds * 1000} />
          <View style={styles.boardArea}>
            {s.puzzle && (
              <PuzzleBoard mask={s.puzzle.mask} width={1180} maxTile={96} highlight={s.phase === 'reveal' ? s.lastTick?.newChars : []} />
            )}
            {shownHelper && (
              <View style={{ alignItems: 'center', gap: 8, marginTop: 30 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  {shownHelper.proportional && <Flag lang={shownHelper.lang} height={22} />}
                  <Text style={[styles.meta, { color: colors.teal }]}>{shownHelper.label}</Text>
                </View>
                <PuzzleBoard mask={shownHelper.mask} width={1000} maxTile={s.puzzle ? Math.round(tileSize(s.puzzle.mask, 1180, 96) * 0.5) : 48} variant="helper" />
              </View>
            )}
          </View>
          <View style={styles.usedRow}>
            <Text style={styles.usedLabel}>Tippelt betűk:</Text>
            <Text style={styles.used}>{s.usedChars.join(' ') || '–'}</Text>
          </View>
          {s.previews.length > 0 && (
            <View style={styles.previews}>
              <Text style={styles.usedLabel}>Következik:</Text>
              {s.previews.map((p, i) => (
                <View key={i} style={{ flex: 1 }}>
                  <PuzzleBoard mask={p.mask} width={480} maxTile={16} variant="preview" />
                </View>
              ))}
            </View>
          )}
        </View>
        <View style={styles.right}>
          <PlayerStrip
            players={[...s.players].sort((a, b) => b.score - a.score)}
            meId={null}
            maxLives={s.config.lives}
            lastTick={s.lastTick}
            showOutcome={s.phase === 'reveal'}
            large
          />
          <View style={{ marginTop: 'auto', alignItems: 'center' }}>
            <Text style={styles.joinSmall}>Csatlakozás: {room.code}</Text>
          </View>
        </View>
      </View>
    );
  }, [room, s, remaining, code, game.lastError, shownHelper]);

  return (
    <View style={styles.outer}>
      <View style={[styles.stage, { transform: [{ scale }] }]}>{body}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { flex: 1, backgroundColor: colors.dark, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  stage: { width: W, height: H, backgroundColor: colors.cream, padding: 48 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 28 },
  brand: { fontSize: 72, fontWeight: '900', color: colors.teal, letterSpacing: 6 },
  huge: { fontSize: 80, fontWeight: '900', color: colors.dark },
  sub: { fontSize: 36, color: colors.muted, fontWeight: '600' },
  code: { fontSize: 200, fontWeight: '900', color: colors.dark, letterSpacing: 40 },
  playerName: { fontSize: 30, fontWeight: '800', color: colors.dark, textAlign: 'center' },
  game: { flex: 1, flexDirection: 'row', gap: 40 },
  left: { flex: 1, gap: 20 },
  right: { width: 560, gap: 16 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between' },
  meta: { fontSize: 38, fontWeight: '800', color: colors.dark },
  boardArea: { flex: 1, justifyContent: 'center' },
  usedRow: { flexDirection: 'row', gap: 16, alignItems: 'center' },
  usedLabel: { fontSize: 28, color: colors.muted, fontWeight: '700' },
  used: { fontSize: 34, fontWeight: '800', color: colors.dark, letterSpacing: 4 },
  previews: { flexDirection: 'row', gap: 20, alignItems: 'center' },
  joinSmall: { fontSize: 32, fontWeight: '800', color: colors.teal },
  standRow: {
    flexDirection: 'row', alignItems: 'center', gap: 24, width: 1100, paddingHorizontal: 28, paddingVertical: 10,
    borderRadius: 20, backgroundColor: colors.white,
  },
  standRank: { fontSize: 44, fontWeight: '900', color: colors.muted, width: 80 },
  standScore: { fontSize: 52, fontWeight: '900', color: colors.dark },
});
