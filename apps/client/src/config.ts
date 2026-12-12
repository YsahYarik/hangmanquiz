import Constants from 'expo-constants';
import { Platform } from 'react-native';

const extra = (Constants.expoConfig?.extra ?? {}) as { serverUrl?: string; publicWebUrl?: string };

/** A WebSocket-szerver címe. Sorrend: EXPO_PUBLIC_SERVER_URL, app.json extra, fejlesztői alapérték. */
export function serverUrl(): string {
  const env = process.env.EXPO_PUBLIC_SERVER_URL || extra.serverUrl;
  if (env) return toWsUrl(env);
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `ws://${window.location.hostname}:8787/ws`;
  }
  return 'ws://localhost:8787/ws';
}

/** A meghívó- és kijelző-linkek alapja. */
export function publicWebUrl(): string {
  const env = process.env.EXPO_PUBLIC_WEB_URL;
  if (env) return env.replace(/\/$/, '');
  if (Platform.OS === 'web' && typeof window !== 'undefined') return window.location.origin;
  return extra.publicWebUrl ?? 'https://hangmanquiz.artifictiongames.com';
}

export const joinLink = (code: string) => `${publicWebUrl()}/j/${code}`;
export const displayLink = (code: string) => `${publicWebUrl()}/d/${code}`;

/** Elfogad teljes címet (wss://…/ws) vagy csak gépnevet (pl. a Render által adott host). */
export function toWsUrl(value: string): string {
  const v = value.trim();
  if (/^wss?:\/\//.test(v)) return v;
  return `wss://${v.replace(/^https?:\/\//, '').replace(/\/+$/, '')}/ws`;
}
