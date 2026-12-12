import { Text, View } from 'react-native';
import { router } from 'expo-router';
import type { ClientState } from '../net/connection';
import { connection } from '../net/connection';
import { Button } from '../ui/Button';
import { font } from '../ui/theme';
import { useProfile } from '../ui/ProfileForm';
import { GameView } from './GameView';
import { LobbyView } from './LobbyView';
import { MatchEndView } from './MatchEndView';
import { RoundEndView } from './RoundEndView';

export function RoomView({ game }: { game: ClientState }) {
  const room = game.room!;
  const s = room.state;
  const me = s.you;
  const [profile] = useProfile();

  // Nem (vagy már nem) játékos ebben a bajnokságban: nézhet, és visszaléphet.
  const seated = me && (me.presence === 'connected' || me.presence === 'disconnected');
  const rejoin = profile && s.phase !== 'matchEnd' && s.phase !== 'aborted' && (
    <View style={{ padding: 12, gap: 8, alignItems: 'center' }}>
      <Text style={font.body}>
        {me?.presence === 'afk_kicked'
          ? 'Inaktivitás miatt kiléptettünk. Visszatérhetsz a pontjaiddal.'
          : 'Jelenleg nézőként látod a szobát.'}
      </Text>
      <Button
        title="Beszállok"
        onPress={() => connection.send({ t: 'join_room', code: room.code, name: profile.name, avatar: profile.avatar, lang: profile.lang })}
      />
    </View>
  );

  const leave = () => {
    connection.leave();
    router.replace('/');
  };

  if (s.phase === 'aborted') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 }}>
        <Text style={font.h2}>A meccs megszakadt.</Text>
        <Button title="Kezdőlap" onPress={leave} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      {!seated && rejoin}
      {s.phase === 'lobby' && <LobbyView room={room} onLeave={leave} />}
      {(s.phase === 'prelude' || s.phase === 'tick' || s.phase === 'reveal' || s.phase === 'roundEnd' || s.phase === 'paused') && (
        <GameView room={room} game={game} onLeave={leave} />
      )}
      {(s.phase === 'roundEnd' || s.phase === 'paused') && <RoundEndView room={room} game={game} onLeave={leave} />}
      {s.phase === 'matchEnd' && <MatchEndView room={room} onLeave={leave} />}
    </View>
  );
}
