import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { BABELGRAM_LANGS, LANGUAGES, type LangCode } from '@hq/engine';
import { AVATAR_IDS, AVATARS, NAME_MAX_LENGTH } from '@hq/protocol';
import { storage } from '../net/storage';
import { FlagLabel } from './Flag';
import { colors, radius } from './theme';

export interface Profile {
  name: string;
  avatar: string;
  /** Saját nyelv: Babelgram módban ezen kapod a segítséget. */
  lang: LangCode;
}

export function useProfile(): [Profile | null, (p: Profile) => void] {
  const [p, setP] = useState<Profile | null>(null);
  useEffect(() => {
    void storage.getProfile().then((p) => setP({ ...p, lang: (BABELGRAM_LANGS as readonly string[]).includes(p.lang) ? (p.lang as LangCode) : 'hu' }));
  }, []);
  const update = (np: Profile) => {
    setP(np);
    void storage.setProfile(np);
  };
  return [p, update];
}

export function ProfileForm({ profile, onChange }: { profile: Profile; onChange: (p: Profile) => void }) {
  return (
    <View style={{ gap: 12 }}>
      <Text style={styles.label}>Neved</Text>
      <TextInput
        testID="name-input"
        value={profile.name}
        onChangeText={(name) => onChange({ ...profile, name })}
        placeholder="pl. Anna"
        maxLength={NAME_MAX_LENGTH}
        autoCapitalize="words"
        autoCorrect={false}
        style={styles.input}
      />
      <Text style={styles.label}>Saját nyelved</Text>
      <View style={styles.avatars}>
        {BABELGRAM_LANGS.map((l) => (
          <Pressable
            key={l}
            accessibilityLabel={LANGUAGES[l].name}
            onPress={() => onChange({ ...profile, lang: l })}
            style={[styles.langChip, profile.lang === l && styles.avatarSel]}
          >
            <FlagLabel lang={l}><Text style={{ fontSize: 15 }}>{LANGUAGES[l].name}</Text></FlagLabel>
          </Pressable>
        ))}
      </View>
      <Text style={{ fontSize: 12, color: colors.muted }}>Babelgram módban ezen a nyelven kapod a segítséget.</Text>
      <Text style={styles.label}>Avatár</Text>
      <View style={styles.avatars}>
        {AVATAR_IDS.map((id) => (
          <Pressable
            key={id}
            accessibilityLabel={id}
            onPress={() => onChange({ ...profile, avatar: id })}
            style={[styles.avatar, profile.avatar === id && styles.avatarSel]}
          >
            <Text style={{ fontSize: 26 }}>{AVATARS[id]}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontWeight: '700', color: colors.dark },
  input: {
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.line,
    borderRadius: radius.m,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 18,
    color: colors.dark,
  },
  avatars: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.line,
  },
  langChip: {
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: radius.m,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.line,
  },
  avatarSel: { borderColor: colors.teal, borderWidth: 3, backgroundColor: colors.tealLight },
});
