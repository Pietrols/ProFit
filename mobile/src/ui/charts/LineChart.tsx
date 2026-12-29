import { Pressable, View } from 'react-native';
import { useAppTheme } from '@/theme/ThemeProvider';
import { CHART_HEIGHT, ChartFrame } from './ChartFrame';

export type ChartPoint = { key: string; x: number; value: number };
const DOT = 10;
const LINE = 2;
const FEW_POINTS = 14;

// Straight lines between points, drawn as rotated strips, so no drawing library is needed.
export function LineChart({
  points,
  min,
  max,
  selected,
  select,
  ...frame
}: {
  points: readonly ChartPoint[];
  min: number;
  max: number;
  selected: string | null;
  select: (key: string) => void;
  maxLabel: string;
  minLabel: string;
  first: string;
  last: string;
  summary: string;
}) {
  const { colors } = useAppTheme();
  return (
    <ChartFrame
      max={frame.maxLabel}
      min={frame.minLabel}
      first={frame.first}
      last={frame.last}
      summary={frame.summary}
    >
      {(width) => {
        const inner = width - DOT;
        const place = ({ x, value }: ChartPoint) => ({
          left: DOT / 2 + x * inner,
          top: CHART_HEIGHT - ((value - min) / (max - min)) * CHART_HEIGHT,
        });
        const nearest = (left: number) =>
          points.reduce((best, point) =>
            Math.abs(place(point).left - left) < Math.abs(place(best).left - left) ? point : best,
          );
        const marked = points.filter(
          (point, index) =>
            points.length <= FEW_POINTS || index === points.length - 1 || point.key === selected,
        );
        return (
          <Pressable
            accessible={false}
            style={{ flex: 1 }}
            onPress={(event) => points.length && select(nearest(event.nativeEvent.locationX).key)}
          >
            <View pointerEvents="none" style={{ flex: 1 }}>
              {points.slice(1).map((point, index) => {
                const from = place(points[index]!);
                const to = place(point);
                const [dx, dy] = [to.left - from.left, to.top - from.top];
                const length = Math.hypot(dx, dy);
                return (
                  <View
                    key={point.key}
                    style={{
                      position: 'absolute',
                      left: (from.left + to.left - length) / 2,
                      top: (from.top + to.top - LINE) / 2,
                      width: length,
                      height: LINE,
                      backgroundColor: colors.accent2,
                      transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
                    }}
                  />
                );
              })}
              {marked.map((point) => {
                const at = place(point);
                const size = point.key === selected ? DOT + 4 : DOT;
                return (
                  <View
                    key={point.key}
                    style={{
                      position: 'absolute',
                      left: at.left - size / 2,
                      top: at.top - size / 2,
                      width: size,
                      height: size,
                      borderRadius: size / 2,
                      borderWidth: 2,
                      borderColor: colors.surface,
                      backgroundColor: colors.accent2,
                    }}
                  />
                );
              })}
            </View>
          </Pressable>
        );
      }}
    </ChartFrame>
  );
}
