import AsyncStorage from '@react-native-async-storage/async-storage';

const KEYS = { token: 'hq.sessionToken', name: 'hq.name', avatar: 'hq.avatar', lang: 'hq.lang' } as const;

export const storage = {
  getToken: () => AsyncStorage.getItem(KEYS.token),
  setToken: (v: string) => AsyncStorage.setItem(KEYS.token, v),
  async getProfile(): Promise<{ name: string; avatar: string; lang: string }> {
    const [name, avatar, lang] = await Promise.all([
      AsyncStorage.getItem(KEYS.name),
      AsyncStorage.getItem(KEYS.avatar),
      AsyncStorage.getItem(KEYS.lang),
    ]);
    return { name: name ?? '', avatar: avatar ?? 'fox', lang: lang ?? 'hu' };
  },
  async setProfile(p: { name: string; avatar: string; lang: string }) {
    await Promise.all([
      AsyncStorage.setItem(KEYS.name, p.name),
      AsyncStorage.setItem(KEYS.avatar, p.avatar),
      AsyncStorage.setItem(KEYS.lang, p.lang),
    ]);
  },
};
