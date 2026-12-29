import { Barlow_400Regular, Barlow_500Medium, Barlow_600SemiBold } from '@expo-google-fonts/barlow';
import { BebasNeue_400Regular } from '@expo-google-fonts/bebas-neue';
import { useFonts } from 'expo-font';
import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider as NavigationThemeProvider,
  type Theme,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo } from 'react';
import { AuthProvider, useArea } from '@/features/auth/AuthProvider';
import { BrokenScreen } from '@/features/problems/BrokenScreen';
import { ProblemReports, watchForProblems } from '@/features/problems/ProblemReports';
import { Reminders } from '@/features/reminders/Reminders';
import { SyncProvider } from '@/features/sync/SyncProvider';
import { WorkoutAlerts } from '@/features/workouts/WorkoutAlerts';
import { ThemeProvider, useAppTheme } from '@/theme/ThemeProvider';
import { fontFamilies } from '@/theme/tokens';

SplashScreen.preventAutoHideAsync();
watchForProblems();

export { BrokenScreen as ErrorBoundary };

export default function RootLayout() {
  const [loaded, error] = useFonts({
    BebasNeue_400Regular,
    Barlow_400Regular,
    Barlow_500Medium,
    Barlow_600SemiBold,
  });

  // Keep the splash screen up until the fonts are ready, so nothing flashes in a fallback face.
  if (!loaded && !error) return null;

  return (
    <ThemeProvider>
      <AuthProvider>
        <ProblemReports />
        <SyncProvider>
          <WorkoutAlerts>
            <Reminders>
              <ThemedNavigation />
            </Reminders>
          </WorkoutAlerts>
        </SyncProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

// Passes ProFit's palette to the navigator so headers, cards and transitions match the app.
// The splash screen also covers the moment the stored sign-in is read, so the app never flashes
// the sign-in screen at someone who is already signed in.
function ThemedNavigation() {
  const { mode, colors } = useAppTheme();
  const area = useArea();

  useEffect(() => {
    if (area !== 'loading') SplashScreen.hideAsync();
  }, [area]);

  const navigationTheme = useMemo<Theme>(() => {
    const base = mode === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      dark: mode === 'dark',
      colors: {
        primary: colors.accent,
        background: colors.bg,
        card: colors.surface,
        text: colors.text,
        border: colors.line,
        notification: colors.accent,
      },
      fonts: {
        regular: { fontFamily: fontFamilies.body, fontWeight: '400' },
        medium: { fontFamily: fontFamilies.bodyMedium, fontWeight: '500' },
        bold: { fontFamily: fontFamilies.bodySemiBold, fontWeight: '600' },
        heavy: { fontFamily: fontFamilies.bodySemiBold, fontWeight: '600' },
      },
    };
  }, [mode, colors]);

  if (area === 'loading') return null;

  // Each area only exists while its guard is true; when sign-in state changes, expo-router moves
  // to the first screen that is still available.
  return (
    <NavigationThemeProvider value={navigationTheme}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerTitleStyle: { fontFamily: fontFamilies.bodySemiBold } }}>
        <Stack.Protected guard={area === 'app'}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="workouts/exercise" options={{ title: 'Exercise results' }} />
          <Stack.Screen name="workouts/history" options={{ title: 'Workout history' }} />
          <Stack.Screen name="workouts/[id]" options={{ title: 'Workout' }} />
          <Stack.Screen name="plans/index" options={{ title: 'My plans' }} />
          <Stack.Screen name="plans/form" options={{ title: 'Plan editor' }} />
          <Stack.Screen name="plans/habit" options={{ title: 'Daily habit' }} />
          <Stack.Screen name="plans/day" options={{ title: 'Day editor' }} />
          <Stack.Screen name="progress" options={{ title: 'Progress' }} />
          <Stack.Screen name="weight" options={{ title: 'Body weight' }} />
          <Stack.Screen name="coach/index" options={{ title: 'Coach' }} />
          <Stack.Screen name="coach/plan" options={{ title: 'Coach' }} />
          <Stack.Screen name="coach/review" options={{ title: 'Coach' }} />
          <Stack.Screen name="meals/entry" options={{ title: 'Food' }} />
          <Stack.Screen name="meals/usual" options={{ title: 'Usual foods' }} />
          <Stack.Screen name="meals/calendar" options={{ title: 'Calendar' }} />
          <Stack.Screen name="meals/settings" options={{ title: 'Food settings' }} />
          <Stack.Screen name="community/index" options={{ title: 'Community' }} />
          <Stack.Screen name="community/new" options={{ title: 'Share' }} />
          <Stack.Screen name="community/profile" options={{ title: 'Public profile' }} />
          <Stack.Screen name="community/share/[id]" options={{ title: 'Shared plan' }} />
          <Stack.Screen name="community/person/[id]" options={{ title: 'Profile' }} />
          <Stack.Screen name="account" options={{ title: 'Your data' }} />
          <Stack.Screen name="reminders" options={{ title: 'Reminders' }} />
          <Stack.Screen name="profile" options={{ title: 'Edit profile' }} />
          <Stack.Screen name="exercises/index" options={{ title: 'Exercises' }} />
          <Stack.Screen name="exercises/[id]" options={{ title: 'Exercise' }} />
          <Stack.Screen name="exercises/form" options={{ title: 'New exercise' }} />
        </Stack.Protected>
        <Stack.Protected guard={area === 'onboarding'}>
          <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={area === 'signIn'}>
          <Stack.Screen name="sign-in" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
    </NavigationThemeProvider>
  );
}
