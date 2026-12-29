import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { useAppTheme } from '@/theme/ThemeProvider';
import { AppText } from '../AppText';

export const CHART_HEIGHT = 140;

// The shared parts of a chart: the axis ends, two quiet lines, the first and last label, and one
// sentence for screen readers, which cannot use the drawing itself.
export function ChartFrame({
  max,
  min,
  first,
  last,
  summary,
  children,
}: {
  max: string;
  min: string;
  first: string;
  last: string;
  summary: string;
  children: (width: number) => ReactNode;
}) {
  const { colors, space } = useAppTheme();
  const [width, setWidth] = useState(0);
  const rule = { position: 'absolute', left: 0, right: 0, height: 1 } as const;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={summary}>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <View
          style={{ flex: 1, height: CHART_HEIGHT }}
          onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        >
          <View style={[rule, { top: 0, backgroundColor: colors.line }]} />
          <View style={[rule, { bottom: 0, backgroundColor: colors.line }]} />
          {width > 0 ? children(width) : null}
        </View>
        <View style={{ justifyContent: 'space-between' }}>
          <AppText variant="caption" color="text2">
            {max}
          </AppText>
          <AppText variant="caption" color="text2">
            {min}
          </AppText>
        </View>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: space.xs }}>
        <AppText variant="caption" color="text2">
          {first}
        </AppText>
        <AppText variant="caption" color="text2">
          {last}
        </AppText>
      </View>
    </View>
  );
}
