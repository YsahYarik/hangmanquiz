import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { normalizeRoomCode } from '@hq/protocol';
import { connection } from '../../net/connection';
import { useGame } from '../../net/useGame';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Common';
import { ProfileForm, useProfile } from '../../ui/ProfileForm';
import { font } from '../../ui/theme';
import { RoomView } from '../../screens/RoomView';

export default function RoomScreen() {
  const params = useLocalSearchParams<{ code: string }>();
  const code = normalizeRoomCode(params.code ?? '');
  const game = useGame();
  const [profile, setProfile] = useProfile();
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (game.lastError) setSent(false);
  }, [game.lastError]);

  const inThisRoom = game.code === code && game.role === 'player' && game.room?.code === code;

  if (inThisRoom && game.room) return <RoomView game={game} />;

  if (game.status !== 'online' || !profile) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={font.body}>Kapcsolódás…</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14, maxWidth: 520, width: '100%', alignSelf: 'center' }}>
      <Text style={[font.title, { textAlign: 'center', marginTop: 12 }]}>Csatlakozás: {code}</Text>
      {game.lastError?.code === 'room_not_found' && (
        <Text style={[font.body, { textAlign: 'center' }]}>Ez a szoba nem létezik vagy már bezárult.</Text>
      )}
      <Card>
        <ProfileForm profile={profile} onChange={setProfile} />
        <Button
          testID="join-this-room"
          title="Belépek"
          disabled={!profile.name.trim() || sent}
          onPress={() => {
            setSent(true);
            connection.clearError();
            connection.send({ t: 'join_room', code, name: profile.name, avatar: profile.avatar, lang: profile.lang });
          }}
        />
      </Card>
      <Button title="Vissza a kezdőlapra" variant="ghost" onPress={() => router.replace('/')} />
    </ScrollView>
  );
}
