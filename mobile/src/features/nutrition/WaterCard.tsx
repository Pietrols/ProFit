import { View } from 'react-native';
import { useAppTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';

const AMOUNTS = [250, 500];
const litres = (ml: number) => `${Math.round(ml / 10) / 100} L`;

export function WaterCard({ water, add }: { water: number; add: (change: number) => void }) {
  const { space } = useAppTheme();
  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <AppText variant="title">Water</AppText>
        <AppText variant="title" color="accent2" accessibilityLiveRegion="polite">
          {litres(water)}
        </AppText>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {AMOUNTS.map((amount) => (
          <Button
            key={amount}
            label={`+${amount} ml`}
            variant="secondary"
            onPress={() => add(amount)}
          />
        ))}
        <Button
          label="-250 ml"
          accessibilityLabel="Remove 250 ml"
          variant="secondary"
          disabled={water === 0}
          onPress={() => add(-250)}
        />
      </View>
    </Card>
  );
}
