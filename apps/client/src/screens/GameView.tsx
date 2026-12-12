import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { foldChar, LANGUAGES, type LangCode, type MaskCell } from '@hq/engine';
import type { RoomSnapshot } from '@hq/protocol';
import type { ClientState } from '../net/connection';
import { connection } from '../net/connection';
import { useRemaining } from '../net/useGame';
import { Button } from '../ui/Button';
import { TimerBar } from '../ui/Common';
import { Keyboard } from '../ui/Keyboard';
import { PlayerStrip } from '../ui/Players';
import { PuzzleBoard, tileSize } from '../ui/PuzzleBoard';
import { categoryLabel, colors, font } from '../ui/theme';

/** A felhasznált betűk közül azok, amelyek szerepelnek a feladványban (a maszkból látszik). */
export function hitSet(mask: MaskCell[] | undefined, lang: LangCode): Set<string> {
  const out = new Set<string>();
  for (const c of mask ?? []) {
    if (c.kind === 'letter' && c.char) out.add(foldChar(lang, c.char) ?? c.char);
  }
  return out;
}

export function GameView({ room, game, onLeave }: { room: RoomSnapshot; game: ClientState; onLeave: () => void }) {
  const s = room.state;
  const { width } = useWindowDimensions();
  const contentWidth = Math.min(width, 640) - 24;
  const remaining = useRemaining(room.phaseEndsAt, game.clockOffset);
  const [menu, setMenu] = useState(false);
  const me = s.you;
  const isHost = me?.playerId === s.hostId;
  const mePlayer = s.players.find((p) => p.id === me?.playerId);
  const lang: LangCode = s.puzzle?.lang ?? 'hu';
  const language = LANGUAGES[lang];
  const hits = useMemo(() => hitSet(s.puzzle?.mask, lang), [s.puzzle, lang]);
  const babel = s.config.mode === 'babelgram';

  const pending = game.pendingPick && game.pendingPick.tickNo === s.tickNo ? game.pendingPick.char : null;
  const selected = pending ?? me?.pick ?? null;
  const myOutcome = s.lastTick?.outcomes.find((o) => o.playerId === me?.playerId);

  let status = '';
  if (s.phase === 'prelude') status = 'Készülj…';
  else if (mePlayer?.role === 'waiting') status = 'A következő feladványtól játszol.';
  else if (mePlayer && mePlayer.lives <= 0) status = 'Elfogyott az életed – nézőként követed a feladvány végéig.';
  else if (s.phase === 'tick') {
    status = selected
      ? pending ? `Tipped: ${selected} … küldés` : `Tipped: ${selected} ✓ (a határidőig módosíthatod)`
      : 'Válassz betűt! Tipp nélkül életet veszítesz.';
  } else if (s.phase === 'reveal' && myOutcome) {
    status = myOutcome.pick === null ? 'Nem tippeltél: −1 élet.'
      : myOutcome.hit ? `${myOutcome.pick}: +${myOutcome.points} pont!`
      : myOutcome.helperOnly ? `${myOutcome.pick}: csak a segítségben szerepel – −1 élet.`
      : `${myOutcome.pick}: nincs benne – −1 élet.`;
  }

  const tickTotal = s.config.tickSeconds * 1000;

  // A helper a főfeladvány lapkáinak kb. fele: másodlagos információ.
  const helperMax = s.puzzle ? Math.max(12, Math.round(tileSize(s.puzzle.mask, contentWidth) * 0.55)) : 20;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={[styles.page, { width: contentWidth + 24 }]}>
        <View style={styles.header}>
          <Text style={font.small}>
            {babel ? `${language.flag} ${language.name} · ` : ''}
            {s.roundIndex + 1}/{s.puzzleCount}. feladvány · {categoryLabel(s.puzzle?.category ?? '')}
            {s.pauseRequested ? ' · szünet a feladvány után' : ''}
          </Text>
          <Pressable onPress={() => setMenu((m) => !m)} accessibilityLabel="Menü">
            <Text style={{ fontSize: 22, color: colors.dark }}>☰</Text>
          </Pressable>
        </View>
        {menu && (
          <View style={styles.menu}>
            {isHost && !s.pauseRequested && <Button title="Szünet a feladvány után" variant="secondary" onPress={() => connection.send({ t: 'pause' })} />}
            {isHost && s.pauseRequested && <Button title="Szünetkérés visszavonása" variant="secondary" onPress={() => connection.send({ t: 'cancel_pause' })} />}
            {isHost && <Button title="Meccs lezárása" variant="danger" onPress={() => connection.send({ t: 'close_room' })} />}
            <Button title="Kilépés a meccsből" variant="ghost" onPress={onLeave} />
          </View>
        )}
        <TimerBar remaining={s.phase === 'tick' ? remaining : s.phase === 'prelude' ? 0 : 0} total={tickTotal} />
        <Text style={styles.timer}>
          {s.phase === 'tick' ? `${Math.ceil(remaining / 1000)} mp` : s.phase === 'prelude' ? 'Indul…' : `${s.tickNo}. kör kiértékelve`}
        </Text>

        {s.puzzle && (
          <View style={styles.board}>
            <PuzzleBoard mask={s.puzzle.mask} width={contentWidth} highlight={s.phase === 'reveal' ? s.lastTick?.newChars : []} />
          </View>
        )}
        {s.puzzle?.helper && (
          <View style={{ gap: 4, alignItems: 'center' }}>
            <Text style={[font.small, { fontWeight: '700' }]}>
              {s.puzzle.helper.proportional ? `${LANGUAGES[s.puzzle.helper.lang].flag} ` : ''}
              {s.puzzle.helper.label}
            </Text>
            <PuzzleBoard mask={s.puzzle.helper.mask} width={contentWidth} maxTile={helperMax} variant="helper" />
          </View>
        )}

        <PlayerStrip
          players={s.players}
          meId={me?.playerId ?? null}
          maxLives={s.config.lives}
          lastTick={s.lastTick}
          showOutcome={s.phase === 'reveal'}
        />
        {me?.afkWarning && (
          <Text style={styles.warn}>Még itt vagy? Ebben a feladványban tippelj, különben kiléptetünk.</Text>
        )}
      </ScrollView>

      <View style={styles.bottom}>
        <Text testID="pick-status" style={styles.status}>{status}</Text>
        <Keyboard
          rows={language.keyboard}
          width={contentWidth}
          used={s.usedChars}
          hits={hits}
          selected={s.phase === 'tick' ? selected : null}
          pending={pending !== null}
          disabled={!me?.canPick}
          onPick={(ch) => connection.pick(ch)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 12, gap: 10, alignSelf: 'center', maxWidth: '100%' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  menu: { gap: 8, padding: 8, backgroundColor: colors.white, borderRadius: 12, borderWidth: 1, borderColor: colors.line },
  timer: { textAlign: 'center', fontWeight: '800', color: colors.dark },
  board: { minHeight: 120, justifyContent: 'center', paddingVertical: 8 },
  warn: { backgroundColor: colors.yellow, padding: 10, borderRadius: 10, fontWeight: '700', textAlign: 'center', color: colors.dark },
  bottom: { padding: 10, gap: 8, borderTopWidth: 1, borderColor: colors.line, backgroundColor: colors.creamDark, alignItems: 'center' },
  status: { fontWeight: '700', color: colors.dark, textAlign: 'center', minHeight: 20 },
});
