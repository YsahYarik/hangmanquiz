import { useEffect } from 'react';
import { AppState, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { connection } from '../net/connection';
import { useGame } from '../net/useGame';
import { StatusBanner, Toasts } from '../ui/Common';
import { colors } from '../ui/theme';

export default function RootLayout() {
  const game = useGame();
  useEffect(() => {
    connection.start();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') connection.reconnectNow();
    });
    return () => sub.remove();
  }, []);
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }} edges={['top', 'bottom']}>
        <StatusBar style="dark" />
        <StatusBanner status={game.status} />
        <View style={{ flex: 1 }}>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.cream } }} />
          <Toasts toasts={game.toasts} />
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
