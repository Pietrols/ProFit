import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useAppTheme } from '@/theme/ThemeProvider';
import { fontFamilies } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { usePhoto } from '../media/usePhoto';
import type { Author } from './api';

export function PersonPhoto({ person, size = 40 }: { person: Omit<Author, 'id'>; size?: number }) {
  const { colors } = useAppTheme();
  const photo = usePhoto(person.photoId);
  const uri = photo.status === 'ready' ? photo.uri : person.avatarUrl;
  const round = { width: size, height: size, borderRadius: size / 2 };
  if (uri) return <Image source={{ uri }} style={round} accessibilityElementsHidden />;
  return (
    <View
      style={[
        round,
        { backgroundColor: colors.accent2, alignItems: 'center', justifyContent: 'center' },
      ]}
    >
      <AppText
        style={{
          fontFamily: fontFamilies.display,
          fontSize: size / 2,
          lineHeight: size / 2 + 2,
          color: colors.onAccent2,
        }}
      >
        {person.name.trim().charAt(0).toUpperCase() || '?'}
      </AppText>
    </View>
  );
}

export function PersonRow({ person, detail }: { person: Author; detail?: string }) {
  const { space } = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${person.name}'s profile`}
      onPress={() => router.push({ pathname: '/community/person/[id]', params: { id: person.id } })}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        minHeight: 48,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <PersonPhoto person={person} />
      <View style={{ flex: 1 }}>
        <AppText variant="bodyStrong">{person.name}</AppText>
        {detail ? (
          <AppText variant="caption" color="text2">
            {detail}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}
