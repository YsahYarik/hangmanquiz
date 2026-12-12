import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { isValidRoomCode, normalizeRoomCode } from '@hq/protocol';
import { connection } from '../net/connection';
import { useGame } from '../net/useGame';
import { Button } from '../ui/Button';
import { Card } from '../ui/Common';
import { ProfileForm, useProfile } from '../ui/ProfileForm';
import { colors, font, radius } from '../ui/theme';

export default function Home() {
  const game = useGame();
  const [profile, setProfile] = useProfile();
  const [code, setCode] = useState('');
  const [waiting, setWaiting] = useState(false);

  // Létrehozás vagy csatlakozás után a szobába lépünk; aktív szobába automatikusan visszaviszünk.
  useEffect(() => {
    if (game.code && game.role === 'player') router.replace(`/room/${game.code}`);
  }, [game.code, game.role]);
  useEffect(() => {
    if (game.lastError) setWaiting(false);
  }, [game.lastError]);

  if (!profile) return null;
  const nameOk = profile.name.trim().length > 0;
  const normalized = normalizeRoomCode(code);

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.header}>
        <Text style={styles.logo}>BABELGRAM</Text>
        <Text style={styles.logoSub}>AKASZTÓFA BAJNOKSÁG</Text>
        <Text style={font.small}>Betűzz gyorsabban, mint a barátaid – akár hét nyelven.</Text>
      </View>
      <Card>
        <ProfileForm profile={profile} onChange={setProfile} />
      </Card>
      <Card>
        <Button
          testID="create-room"
          title="Új szoba"
          disabled={!nameOk || waiting || game.status !== 'online'}
          onPress={() => {
            setWaiting(true);
            connection.clearError();
            connection.send({ t: 'create_room', name: profile.name, avatar: profile.avatar, lang: profile.lang });
          }}
        />
        <Text style={[font.small, { textAlign: 'center' }]}>vagy csatlakozz kóddal</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput
            testID="code-input"
            value={code}
            onChangeText={(t) => setCode(normalizeRoomCode(t).slice(0, 4))}
            placeholder="KÓD"
            autoCapitalize="characters"
            autoCorrect={false}
            style={styles.codeInput}
          />
          <Button
            testID="join-room"
            title="Belépés"
            style={{ flex: 1 }}
            disabled={!nameOk || !isValidRoomCode(normalized) || waiting || game.status !== 'online'}
            onPress={() => {
              setWaiting(true);
              connection.clearError();
              connection.send({ t: 'join_room', code: normalized, name: profile.name, avatar: profile.avatar, lang: profile.lang });
            }}
          />
        </View>
      </Card>
      <Text style={[font.small, { textAlign: 'center' }]}>
        Vendégként is játszhatsz. Fiók, statisztika és profil hamarosan.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 14, maxWidth: 520, width: '100%', alignSelf: 'center' },
  header: { alignItems: 'center', paddingVertical: 18, gap: 2 },
  logo: { fontSize: 38, fontWeight: '900', color: colors.teal, letterSpacing: 2 },
  logoSub: { fontSize: 15, fontWeight: '800', color: colors.dark, letterSpacing: 4, marginBottom: 6 },
  codeInput: {
    width: 120,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.line,
    borderRadius: radius.m,
    paddingHorizontal: 12,
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 4,
    textAlign: 'center',
    color: colors.dark,
  },
});
