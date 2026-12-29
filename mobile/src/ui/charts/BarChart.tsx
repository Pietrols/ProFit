import { Pressable, View } from 'react-native';
import { useAppTheme } from '@/theme/ThemeProvider';
import { CHART_HEIGHT, ChartFrame } from './ChartFrame';

export type ChartBar = { key: string; value: number | null };

// Bars from zero. Tapping anywhere in a column picks it, so thin bars are still easy to hit.
export function BarChart({
  bars,
  max,
  selected,
  select,
  target,
  ...frame
}: {
  bars: readonly ChartBar[];
  max: number;
  selected: string | null;
  select: (key: string) => void;
  target?: number | null;
  maxLabel: string;
  first: string;
  last: string;
  summary: string;
}) {
  const { colors } = useAppTheme();
  const gap = bars.length > 14 ? 2 : 6;
  return (
    <ChartFrame
      max={frame.maxLabel}
      min="0"
      first={frame.first}
      last={frame.last}
      summary={frame.summary}
    >
      {() => (
        <>
          <View style={{ flex: 1, flexDirection: 'row', gap }}>
            {bars.map((bar) => (
              <Pressable
                key={bar.key}
                accessible={false}
                disabled={bar.value === null}
                onPress={() => select(bar.key)}
                style={{ flex: 1, height: CHART_HEIGHT, justifyContent: 'flex-end' }}
              >
                <View
                  style={{
                    // A real but tiny value still gets a sliver; nothing logged gets nothing.
                    height: bar.value
                      ? Math.max(3, (Math.min(bar.value, max) / max) * CHART_HEIGHT)
                      : 0,
                    maxWidth: 28,
                    width: '100%',
                    alignSelf: 'center',
                    borderTopLeftRadius: 4,
                    borderTopRightRadius: 4,
                    backgroundColor: colors.accent2,
                    opacity: selected && selected !== bar.key ? 0.45 : 1,
                  }}
                />
              </Pressable>
            ))}
          </View>
          {target && target <= max ? (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: (target / max) * CHART_HEIGHT,
                height: 1,
                backgroundColor: colors.text2,
              }}
            />
          ) : null}
        </>
      )}
    </ChartFrame>
  );
}
