import { View } from 'react-native';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { ColorTokens } from '@/theme/tokens';

// A filled track. Past the end it stays full: the number beside it says how far over.
export function Meter({
  value,
  max,
  color = 'accent2',
  height = 10,
  label,
}: {
  value: number;
  max: number;
  color?: keyof ColorTokens;
  height?: number;
  label: string;
}) {
  const { colors, radius } = useAppTheme();
  const share = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: Math.round(max), now: Math.round(Math.min(value, max)) }}
      style={{
        height,
        borderRadius: radius.pill,
        backgroundColor: colors.surface2,
        overflow: 'hidden',
      }}
    >
      <View
        style={{
          width: `${share * 100}%`,
          height,
          borderRadius: radius.pill,
          backgroundColor: colors[color],
        }}
      />
    </View>
  );
}
