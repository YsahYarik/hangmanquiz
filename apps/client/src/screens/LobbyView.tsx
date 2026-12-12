import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { BABELGRAM_LANGS, CONFIG_LIMITS, LANGUAGES, type LangCode, type MatchConfig } from '@hq/engine';
import type { RoomSnapshot } from '@hq/protocol';
import { displayLink, joinLink } from '../config';
import { connection } from '../net/connection';
import { useGame } from '../net/useGame';
import { Button } from '../ui/Button';
import { Card } from '../ui/Common';
import { LobbyList } from '../ui/Players';
import { FlagLabel } from '../ui/Flag';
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

/** Értékösszevetés; a listáknál a sorrend nem számít (a szerver rendezi). */
function sameValue(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) return JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Az aktuális módban és nyelven játszható kategóriák (ha a szerver még nem küldte: mind). */
function availableCategories(av: { classic: Partial<Record<LangCode, string[]>>; babel: string[] }, cfg: MatchConfig): string[] {
  const list = cfg.mode === 'babelgram' ? av.babel : av.classic[cfg.classicLang];
  return list && list.length ? list : Object.keys(CATEGORY_LABELS);
}

/** Becsült játékidő percben: feladványonként felvezetés, kb. 8 kör, kiértékelés, eredmény. */
function estimateMinutes(cfg: MatchConfig): number {
  const perPuzzle = 3 + 8 * (cfg.tickSeconds + 1.5) + 5;
  return Math.max(1, Math.round((cfg.puzzleCount * perPuzzle) / 60));
}

/**
 * Játékosnézet: a szervező beállításai tömören, csak olvasható formában.
 * A frissen módosított sor pár másodpercig kiemelve látszik.
 */
function SettingsSummary({ cfg }: { cfg: MatchConfig }) {
  const babel = cfg.mode === 'babelgram';
  const game = useGame();
  const allCats = availableCategories(game.categories, cfg);
  const rows: [string, string, string][] = [
    ['mode', 'Játékmód', babel ? 'Babelgram' : 'Classic'],
    babel
      ? ['languages', 'Nyelvek', cfg.languages.map((l) => LANGUAGES[l].name).join(', ')]
      : ['classicLang', 'Nyelv', LANGUAGES[cfg.classicLang].name],
    ...(babel ? [['helperMode', 'Segítség', cfg.helperMode === 'own' ? 'a saját nyelveden' : 'a feladvány nyelvén'] as [string, string, string]] : []),
    ['lives', 'Életek', `${cfg.lives} feladványonként`],
    ['tickSeconds', 'Tippidő', `${cfg.tickSeconds} mp`],
    ['puzzleCount', 'Feladványok', `${cfg.puzzleCount} db`],
    ['categories', 'Kategóriák', (cfg.categories.length ? cfg.categories.filter((c) => allCats.includes(c)) : allCats).map((c) => CATEGORY_LABELS[c] ?? c).join(', ')],
  ];
  const prev = useRef<MatchConfig>(cfg);
  const [changed, setChanged] = useState<Set<string>>(new Set());
  useEffect(() => {
    const keys = (Object.keys(cfg) as (keyof MatchConfig)[]).filter((k) => !sameValue(cfg[k], prev.current[k]));
    prev.current = cfg;
    if (!keys.length) return;
    setChanged(new Set(keys));
    const t = setTimeout(() => setChanged(new Set()), 2500);
    return () => clearTimeout(t);
  }, [cfg]);

  return (
    <Card>
      <Text style={font.h2}>A játék beállításai</Text>
      <View style={{ gap: 2 }}>
        {rows.map(([key, label, value]) => (
          <View key={key} testID={`summary-${key}`} style={[styles.sumRow, changed.has(key) && styles.sumRowChanged]}>
            <Text style={styles.sumLabel}>{label}</Text>
            <Text style={styles.sumValue}>{value}</Text>
          </View>
        ))}
      </View>
      <Text style={font.small}>Várható játékidő: kb. {estimateMinutes(cfg)} perc. A beállításokat a szervező módosíthatja.</Text>
    </Card>
  );
}

export function LobbyView({ room, onLeave }: { room: RoomSnapshot; onLeave: () => void }) {
  const s = room.state;
  const meId = s.you?.playerId ?? null;
  const isHost = meId === s.hostId;
  // Helyi, még vissza nem igazolt módosítások: gyors egymás utáni kattintásnál
  // ne a régi szerverállapotból számoljuk a következőt (különben visszaáll).
  const [draft, setDraft] = useState<Partial<MatchConfig>>({});
  useEffect(() => {
    setDraft((d) => {
      const left: Partial<MatchConfig> = {};
      for (const [k, v] of Object.entries(d)) {
        if (!sameValue(v, (s.config as unknown as Record<string, unknown>)[k])) (left as Record<string, unknown>)[k] = v;
      }
      return Object.keys(left).length === Object.keys(d).length ? d : left;
    });
  }, [s.config]);
  // Ha a szerver elutasította a módosítást, pár másodperc után a szerverállapot érvényes.
  useEffect(() => {
    if (!Object.keys(draft).length) return;
    const t = setTimeout(() => setDraft({}), 3000);
    return () => clearTimeout(t);
  }, [draft]);
  const cfg: MatchConfig = { ...s.config, ...draft };
  const set = (config: Partial<MatchConfig>) => {
    setDraft((d) => ({ ...d, ...config }));
    connection.send({ t: 'update_config', config });
  };
  const connected = s.players.filter((p) => p.presence === 'connected').length;
  const link = joinLink(room.code);

  const share = async () => {
    if (Platform.OS === 'web') {
      await Clipboard.setStringAsync(link);
      return;
    }
    await Share.share({ message: `Gyere játszani Babelgramot! Kód: ${room.code} ${link}` });
  };

  const game = useGame();
  const babel = cfg.mode === 'babelgram';
  const toggleLang = (l: LangCode) => {
    const next = cfg.languages.includes(l) ? cfg.languages.filter((x) => x !== l) : [...cfg.languages, l];
    if (next.length > 0) set({ languages: next });
  };
  // Csak a játszható (elég feladvánnyal rendelkező) kategóriák az aktuális módban és nyelven.
  const cats = availableCategories(game.categories, cfg);
  const toggleCat = (c: string) => {
    const cur = cfg.categories.length ? cfg.categories.filter((x) => cats.includes(x)) : cats;
    const next = cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c];
    if (next.length === 0) return; // legalább egy kategória maradjon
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

      {isHost ? (
        <>
      <Card>
        <Text style={font.h2}>Játékmód</Text>
        <View style={styles.modes}>
          <Pressable
            testID="mode-classic"
            disabled={!isHost}
            onPress={() => set({ mode: 'classic' })}
            style={[styles.mode, !babel && styles.modeSel]}
          >
            <Text style={[styles.modeTitle, !babel && { color: colors.white }]}>Classic</Text>
            <Text style={[styles.modeDesc, !babel && { color: colors.white }]}>Egy nyelven minden: feladvány, segítség, billentyűzet.</Text>
          </Pressable>
          <Pressable
            testID="mode-babelgram"
            disabled={!isHost}
            onPress={() => set({ mode: 'babelgram' })}
            style={[styles.mode, babel && styles.modeSel]}
          >
            <Text style={[styles.modeTitle, babel && { color: colors.white }]}>Babelgram</Text>
            <Text style={[styles.modeDesc, babel && { color: colors.white }]}>
              Minden feladvány más nyelven érkezhet. A segítséget a saját nyelveden kapod.
            </Text>
          </Pressable>
          <View style={[styles.mode, { opacity: 0.5 }]}>
            <Text style={styles.modeTitle}>Babelgram Hardcore</Text>
            <Text style={styles.modeDesc}>A világ összes írása: arab, héber, kínai, koreai… Hamarosan.</Text>
          </View>
        </View>

        {!babel && (
          <View style={{ gap: 6 }}>
            <Text style={styles.optLabel}>Nyelv</Text>
            <View style={styles.chips}>
              {game.classicLangs.map((l) => (
                <Pressable
                  key={l}
                  disabled={!isHost}
                  onPress={() => set({ classicLang: l })}
                  style={[styles.chip, cfg.classicLang === l && styles.chipSel]}
                >
                  <FlagLabel lang={l}>
                    <Text style={[styles.chipText, cfg.classicLang === l && { color: colors.white }]}>{LANGUAGES[l].name}</Text>
                  </FlagLabel>
                </Pressable>
              ))}
            </View>
            {cfg.classicLang !== 'hu' && (
              <Text style={font.small}>Ezen a nyelven egyelőre csak egy kis mintakészlet van.</Text>
            )}
          </View>
        )}

        {babel && (
          <>
            <View style={{ gap: 6 }}>
              <Text style={styles.optLabel}>Nyelvek a játékban</Text>
              <View style={styles.chips}>
                {BABELGRAM_LANGS.map((l) => {
                  const on = cfg.languages.includes(l);
                  return (
                    <Pressable
                      key={l}
                      testID={`lang-${l}`}
                      disabled={!isHost}
                      onPress={() => toggleLang(l)}
                      style={[styles.chip, on && styles.chipSel]}
                    >
                      <FlagLabel lang={l}>
                        <Text style={[styles.chipText, on && { color: colors.white }]}>{on ? '☑' : '☐'} {LANGUAGES[l].name}</Text>
                      </FlagLabel>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <View style={{ gap: 6 }}>
              <Text style={styles.optLabel}>Segítség nyelve</Text>
              <View style={styles.chips}>
                {(['own', 'puzzle'] as const).map((m) => (
                  <Pressable
                    key={m}
                    disabled={!isHost}
                    onPress={() => set({ helperMode: m })}
                    style={[styles.chip, cfg.helperMode === m && styles.chipSel]}
                  >
                    <Text style={[styles.chipText, cfg.helperMode === m && { color: colors.white }]}>
                      {m === 'own' ? 'Saját nyelven' : 'A feladvány nyelvén (nehezebb)'}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Text style={font.small}>
                {cfg.helperMode === 'own'
                  ? 'A segítség a feladvánnyal arányosan nyílik: ha a feladvány fele felfedett, a segítség fele is.'
                  : 'A segítség is a feladvány nyelvén van, és a tippelt betűk nyitják.'}
              </Text>
            </View>
          </>
        )}
      </Card>

      <Card>
        <Text style={font.h2}>Szabályok</Text>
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

        </>
      ) : (
        <SettingsSummary cfg={cfg} />
      )}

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
  modes: { gap: 8 },
  mode: { borderWidth: 1.5, borderColor: colors.teal, borderRadius: radius.m, padding: 12, gap: 2, backgroundColor: colors.white },
  modeSel: { backgroundColor: colors.teal },
  modeTitle: { fontWeight: '800', fontSize: 16, color: colors.dark },
  modeDesc: { fontSize: 13, color: colors.muted },
  sumRow: { flexDirection: 'row', gap: 12, paddingVertical: 6, paddingHorizontal: 8, borderRadius: 8 },
  sumRowChanged: { backgroundColor: colors.yellow },
  sumLabel: { width: 100, color: colors.muted, fontWeight: '600' },
  sumValue: { flex: 1, color: colors.dark, fontWeight: '700' },
});
