import AsyncStorage from '@react-native-async-storage/async-storage';

const KEYS = { token: 'hq.sessionToken', name: 'hq.name', avatar: 'hq.avatar' } as const;

export const storage = {
  getToken: () => AsyncStorage.getItem(KEYS.token),
  setToken: (v: string) => AsyncStorage.setItem(KEYS.token, v),
  async getProfile(): Promise<{ name: string; avatar: string }> {
    const [name, avatar] = await Promise.all([AsyncStorage.getItem(KEYS.name), AsyncStorage.getItem(KEYS.avatar)]);
    return { name: name ?? '', avatar: avatar ?? 'fox' };
  },
  async setProfile(p: { name: string; avatar: string }) {
    await Promise.all([AsyncStorage.setItem(KEYS.name, p.name), AsyncStorage.setItem(KEYS.avatar, p.avatar)]);
  },
};
