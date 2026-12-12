import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { RoomSnapshot } from '@hq/protocol';
import { avatarEmoji } from '@hq/protocol';
import { connection } from '../net/connection';
import { Button } from '../ui/Button';
import { Card } from '../ui/Common';
import { colors, font } from '../ui/theme';

export function MatchEndView({ room, onLeave }: { room: RoomSnapshot; onLeave: () => void }) {
  const s = room.state;
  const meId = s.you?.playerId;
  const isHost = meId === s.hostId;
  const me = s.players.find((p) => p.id === meId);
  const winners = s.standings.filter((x) => s.winners.includes(x.playerId));
  const closed = s.endReason === 'host_closed';
  const stayers = s.players.filter((p) => p.staysForNext && p.id !== s.hostId);

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={[font.title, { textAlign: 'center' }]}>{closed ? 'A szervező lezárta a meccset' : 'Vége a bajnokságnak!'}</Text>
      {!closed && winners.length > 0 && (
        <Card style={{ alignItems: 'center', backgroundColor: colors.yellow }}>
          <Text style={{ fontSize: 44 }}>{winners.map((w) => avatarEmoji(w.avatar)).join(' ')}</Text>
          <Text style={[font.h2, { textAlign: 'center' }]}>
            {winners.length > 1 ? 'Közös győzelem: ' : 'Győztes: '}
            {winners.map((w) => w.name).join(', ')}
          </Text>
          {meId && s.winners.includes(meId) && <Text style={font.body}>Gratulálunk, nyertél! 🏆</Text>}
        </Card>
      )}
      {closed && <Text style={[font.small, { textAlign: 'center' }]}>Lezárt meccs nem számít győzelemnek.</Text>}
      <Card>
        {s.standings.map((st) => (
          <View key={st.playerId} style={styles.row}>
            <Text style={styles.rank}>{st.rank}.</Text>
            <Text style={{ fontSize: 22 }}>{avatarEmoji(st.avatar)}</Text>
            <Text style={[font.body, { flex: 1, fontWeight: st.playerId === meId ? '800' : '500' }]}>{st.name}</Text>
            <Text style={styles.score}>{st.score}</Text>
          </View>
        ))}
      </Card>

      <Card>
        <Text style={font.h2}>Következő bajnokság</Text>
        <Text style={font.small}>Ugyanebben a szobában, azonos kóddal és kijelző-linkkel.</Text>
        {isHost ? (
          <>
            <Text style={font.body}>
              {stayers.length ? `Maradnak: ${stayers.map((p) => p.name).join(', ')}` : 'Még senki nem jelezte, hogy marad.'}
            </Text>
            <Button testID="start-next" title="Új bajnokság" onPress={() => connection.send({ t: 'start_next' })} />
          </>
        ) : me ? (
          <Button
            testID="stay-next"
            title={me.staysForNext ? 'Maradok ✓ (visszavonás)' : 'Maradok a következőre'}
            variant={me.staysForNext ? 'secondary' : 'primary'}
            onPress={() => connection.send({ t: 'stay_for_next', stays: !me.staysForNext })}
          />
        ) : null}
      </Card>
      <Text style={[font.small, { textAlign: 'center' }]}>
        Vendégként játszottál? Fiókkal hamarosan elmentheted a győzelmeidet.
      </Text>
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
