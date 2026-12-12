import { Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { CONFIG_LIMITS, type MatchConfig } from '@hq/engine';
import type { RoomSnapshot } from '@hq/protocol';
import { displayLink, joinLink } from '../config';
import { connection } from '../net/connection';
import { Button } from '../ui/Button';
import { Card } from '../ui/Common';
import { LobbyList } from '../ui/Players';
import { CATEGORY_LABELS, colors, font, radius } from '../ui/theme';

function Options<T extends number>(props: {
  label: string;
  value: T;
  options: readonly T[];
  suffix?: string;
  enabled: boolean;
  onChange: (v: T) => void;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.optLabel}>{props.label}</Text>
      <View style={styles.chips}>
        {props.options.map((o) => (
          <Pressable
            key={o}
            disabled={!props.enabled}
            onPress={() => props.onChange(o)}
            style={[styles.chip, o === props.value && styles.chipSel, !props.enabled && o !== props.value && { opacity: 0.4 }]}
          >
            <Text style={[styles.chipText, o === props.value && { color: colors.white }]}>
              {o}
              {props.suffix ?? ''}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function LobbyView({ room, onLeave }: { room: RoomSnapshot; onLeave: () => void }) {
  const s = room.state;
  const meId = s.you?.playerId ?? null;
  const isHost = meId === s.hostId;
  const cfg = s.config;
  const set = (config: Partial<MatchConfig>) => connection.send({ t: 'update_config', config });
  const connected = s.players.filter((p) => p.presence === 'connected').length;
  const link = joinLink(room.code);

  const share = async () => {
    if (Platform.OS === 'web') {
      await Clipboard.setStringAsync(link);
      return;
    }
    await Share.share({ message: `Gyere játszani az Akasztófa Bajnokságba! Kód: ${room.code} ${link}` });
  };

  const cats = Object.keys(CATEGORY_LABELS);
  const toggleCat = (c: string) => {
    const cur = cfg.categories.length ? cfg.categories : cats;
    const next = cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c];
    set({ categories: next.length === cats.length ? [] : next });
  };

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Card style={{ alignItems: 'center' }}>
        <Text style={font.small}>Szobakód</Text>
        <Text testID="room-code" style={styles.code}>{room.code}</Text>
        <Text style={font.small} selectable>{link}</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button title={Platform.OS === 'web' ? 'Link másolása' : 'Meghívás'} variant="secondary" onPress={() => void share()} />
          <Button
            title="Kijelző-link"
            variant="secondary"
            onPress={() => void Clipboard.setStringAsync(displayLink(room.code))}
          />
        </View>
        <Text style={[font.small, { textAlign: 'center' }]}>
          A kijelző-linket tévén vagy laptopon nyisd meg; nem foglal játékoshelyet.
        </Text>
      </Card>

      <Card>
        <Text style={font.h2}>
          Játékosok ({s.players.length}/{cfg.maxPlayers})
        </Text>
        <LobbyList
          players={s.players}
          meId={meId}
          canRemove={isHost}
          onRemove={(id) => connection.send({ t: 'remove_player', playerId: id })}
        />
      </Card>

      <Card>
        <Text style={font.h2}>Szabályok{isHost ? '' : ' (a szervező állítja)'}</Text>
        <Options label="Életek feladványonként" value={cfg.lives} options={CONFIG_LIMITS.lives} enabled={isHost} onChange={(lives) => set({ lives })} />
        <Options label="Tippidő" value={cfg.tickSeconds} options={CONFIG_LIMITS.tickSeconds} suffix=" mp" enabled={isHost} onChange={(tickSeconds) => set({ tickSeconds })} />
        <Options label="Feladványok száma" value={cfg.puzzleCount} options={CONFIG_LIMITS.puzzleCount} enabled={isHost} onChange={(puzzleCount) => set({ puzzleCount })} />
        <View style={{ gap: 6 }}>
          <Text style={styles.optLabel}>Kategóriák</Text>
          <View style={styles.chips}>
            {cats.map((c) => {
              const on = cfg.categories.length === 0 || cfg.categories.includes(c);
              return (
                <Pressable key={c} disabled={!isHost} onPress={() => toggleCat(c)} style={[styles.chip, on && styles.chipSel]}>
                  <Text style={[styles.chipText, on && { color: colors.white }]}>{CATEGORY_LABELS[c]}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </Card>

      {isHost ? (
        <Button
          testID="start-match"
          title={connected < 2 ? 'Várakozás játékosokra…' : 'Bajnokság indítása'}
          disabled={connected < 2}
          onPress={() => connection.send({ t: 'start' })}
        />
      ) : (
        <Text style={[font.body, { textAlign: 'center' }]}>Várakozás a szervezőre…</Text>
      )}
      <Button title="Kilépés" variant="ghost" onPress={onLeave} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 14, maxWidth: 620, width: '100%', alignSelf: 'center' },
  code: { fontSize: 52, fontWeight: '900', letterSpacing: 10, color: colors.teal },
  optLabel: { fontWeight: '700', color: colors.dark },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radius.m,
    borderWidth: 1.5,
    borderColor: colors.teal,
    backgroundColor: colors.white,
  },
  chipSel: { backgroundColor: colors.teal },
  chipText: { fontWeight: '700', color: colors.teal },
});
