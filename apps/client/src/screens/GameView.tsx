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
import { RevealPopup } from './RevealPopup';
import { Flag } from '../ui/Flag';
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
  const { width, height } = useWindowDimensions();
  // Fekvő telefon: széles feladvány, lapos billentyűzet, tömör fejléc.
  const landscape = width > height && height < 600;
  // Fekvőben két oszlop: balra a feladvány, jobbra a billentyűzet.
  const kbWidth = landscape ? Math.min(440, width * 0.42) : 0;
  const contentWidth = landscape ? width - kbWidth - 24 : Math.min(width, 640) - 24;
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
  // A kiértékelés hossza (a szerver állítja; a sáv a fázis elején mért hátralévő időhöz igazodik).
  const revealTotal = 6000;
  const active = s.players.filter((p) => p.role === 'active' && p.lives > 0 && p.presence === 'connected');
  const picked = active.filter((p) => p.hasPicked).length;
  const rank = mePlayer ? 1 + s.players.filter((p) => p.score > mePlayer.score).length : null;
  const timerText = s.phase === 'tick' ? `${Math.ceil(remaining / 1000)} mp` : s.phase === 'prelude' ? 'Indul…' : `${s.tickNo}. kör kiértékelve`;

  // A helper a főfeladvány lapkáinak kb. fele: másodlagos információ.
  const boardWidth = contentWidth;
  // Fekvőben a feladvány magasságát is figyeljük (fejléc, helper, játékosok helye levonva).
  const boardHeight = landscape ? Math.max(120, height * 0.5) : undefined;
  const helperMax = s.puzzle ? Math.max(12, Math.round(tileSize(s.puzzle.mask, boardWidth, 52, boardHeight) * 0.55)) : 20;
  const kbMaxHeight = landscape ? height - 60 : undefined;

  const header = (
    <View style={styles.header}>
      {babel && <Flag lang={lang} height={13} style={{ marginRight: 6 }} />}
      <Text style={[font.small, { flexShrink: 1, flex: 1 }]} numberOfLines={1}>
        {babel ? `${language.name} · ` : ''}
        {s.roundIndex + 1}/{s.puzzleCount}. feladvány · {categoryLabel(s.puzzle?.category ?? '')}
        {s.pauseRequested ? ' · szünet a feladvány után' : ''}
      </Text>
      <Pressable onPress={() => setMenu((m) => !m)} accessibilityLabel="Menü" hitSlop={10}>
        <Text style={{ fontSize: 22, color: colors.dark }}>☰</Text>
      </Pressable>
    </View>
  );

  // Saját állapot: helyezés, pont, élet; jobbra idő és hogy hányan tippeltek.
  const meBar = (
    <View style={styles.meBar}>
      {mePlayer && mePlayer.role !== 'waiting' ? (
        <Text testID="me-summary" style={styles.meText} numberOfLines={1}>
          <Text style={{ color: colors.red }}>{'♥'.repeat(Math.max(0, mePlayer.lives))}</Text>
          <Text style={{ color: colors.line }}>{'♥'.repeat(Math.max(0, s.config.lives - mePlayer.lives))}</Text>
          {'  '}{rank}. hely · {mePlayer.score} p
        </Text>
      ) : <View style={{ flex: 1 }} />}
      <Text testID="picked-count" style={styles.timer}>
        {timerText}
        {s.phase === 'tick' ? <Text style={{ color: colors.teal }}>{`  ·  ${picked}/${active.length} tippelt`}</Text> : null}
      </Text>
    </View>
  );

  const menuBox = menu && (
    <View style={styles.menu}>
      {isHost && !s.pauseRequested && <Button title="Szünet a feladvány után" variant="secondary" onPress={() => connection.send({ t: 'pause' })} />}
      {isHost && s.pauseRequested && <Button title="Szünetkérés visszavonása" variant="secondary" onPress={() => connection.send({ t: 'cancel_pause' })} />}
      {isHost && <Button title="Meccs lezárása" variant="danger" onPress={() => connection.send({ t: 'close_room' })} />}
      <Button title="Kilépés a meccsből" variant="ghost" onPress={onLeave} />
    </View>
  );

  const boards = (
    <>
      {s.puzzle && (
        <View style={[styles.board, landscape && { minHeight: 0, paddingVertical: 2 }]}>
          <PuzzleBoard mask={s.puzzle.mask} width={boardWidth} height={boardHeight} highlight={s.phase === 'reveal' ? s.lastTick?.newChars : []} />
        </View>
      )}
      {s.puzzle?.helper && (
        <View style={{ gap: 4, alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {s.puzzle.helper.proportional && <Flag lang={s.puzzle.helper.lang} height={12} />}
            <Text style={[font.small, { fontWeight: '700' }]}>{s.puzzle.helper.label}</Text>
          </View>
          <PuzzleBoard mask={s.puzzle.helper.mask} width={boardWidth} maxTile={helperMax} variant="helper" />
        </View>
      )}
    </>
  );

  const strip = (
    <PlayerStrip
      players={s.players}
      meId={me?.playerId ?? null}
      maxLives={s.config.lives}
      lastTick={s.lastTick}
      showOutcome={s.phase === 'reveal'}
    />
  );

  const keyboard = (
    <View style={[styles.bottom, landscape && styles.side, landscape && { width: kbWidth }]}>
      <Text testID="pick-status" style={styles.status}>{status}</Text>
      <Keyboard
        rows={language.keyboard}
        width={landscape ? kbWidth - 16 : contentWidth}
        maxHeight={kbMaxHeight}
        scores={s.puzzle?.scores}
        used={s.usedChars}
        hits={hits}
        selected={s.phase === 'tick' ? selected : null}
        pending={pending !== null}
        disabled={!me?.canPick}
        onPick={(ch) => connection.pick(ch)}
      />
    </View>
  );

  return (
    <View style={{ flex: 1, flexDirection: landscape ? 'row' : 'column' }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.page, { width: contentWidth + 24 }, landscape && { paddingVertical: 6, gap: 6 }]}
      >
        {header}
        {menuBox}
        <TimerBar remaining={s.phase === 'tick' ? remaining : 0} total={tickTotal} />
        {meBar}
        {boards}
        {strip}
        {me?.afkWarning && (
          <Text style={styles.warn}>Még itt vagy? Ebben a feladványban tippelj, különben kiléptetünk.</Text>
        )}
      </ScrollView>
      {keyboard}
      {s.phase === 'reveal' && <RevealPopup s={s} remaining={remaining} total={revealTotal} />}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 12, gap: 10, alignSelf: 'center', maxWidth: '100%' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  menu: { gap: 8, padding: 8, backgroundColor: colors.white, borderRadius: 12, borderWidth: 1, borderColor: colors.line },
  timer: { textAlign: 'center', fontWeight: '800', color: colors.dark },
  meBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  meText: { fontWeight: '800', color: colors.dark, fontSize: 15, flex: 1 },
  side: { borderTopWidth: 0, borderLeftWidth: 1, justifyContent: 'center' },
  board: { minHeight: 120, justifyContent: 'center', paddingVertical: 8 },
  warn: { backgroundColor: colors.yellow, padding: 10, borderRadius: 10, fontWeight: '700', textAlign: 'center', color: colors.dark },
  bottom: { padding: 10, gap: 8, borderTopWidth: 1, borderColor: colors.line, backgroundColor: colors.creamDark, alignItems: 'center' },
  status: { fontWeight: '700', color: colors.dark, textAlign: 'center', minHeight: 20 },
});
