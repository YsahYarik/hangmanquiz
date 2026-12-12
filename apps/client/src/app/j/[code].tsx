import { Redirect, useLocalSearchParams } from 'expo-router';
import { normalizeRoomCode } from '@hq/protocol';

/** Meghívólink: /j/KÓD → szoba nézet, ahol szükség esetén csatlakozunk. */
export default function JoinLink() {
  const { code } = useLocalSearchParams<{ code: string }>();
  return <Redirect href={`/room/${normalizeRoomCode(code ?? '')}`} />;
}
