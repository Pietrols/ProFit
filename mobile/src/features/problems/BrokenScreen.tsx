import type { ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { View } from 'react-native';
import { ThemeProvider, useAppTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { noteProblem } from './ProblemReports';

// Replaces the whole app when a screen fails to draw. It stands alone, because whatever broke may be
// one of the things a normal screen needs.
export function BrokenScreen({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    noteProblem(error, false);
    void SplashScreen.hideAsync();
  }, [error]);
  return (
    <ThemeProvider>
      <Message retry={retry} />
    </ThemeProvider>
  );
}

function Message({ retry }: Pick<ErrorBoundaryProps, 'retry'>) {
  const { colors, space } = useAppTheme();
  return (
    <View
      style={{
        flex: 1,
        justifyContent: 'center',
        gap: space.md,
        padding: space.xl,
        backgroundColor: colors.bg,
      }}
    >
      <AppText variant="title" accessibilityRole="header">
        Something broke
      </AppText>
      <AppText>
        What you logged is safe on this phone. Try again, or close ProFit and open it once more.
      </AppText>
      <AppText color="text2">
        A short report without any of your data is sent, so it can be fixed.
      </AppText>
      <Button label="Try again" onPress={() => void retry()} />
    </View>
  );
}
