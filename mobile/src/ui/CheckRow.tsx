import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable } from 'react-native';
import { useAppTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';
import { AppText } from './AppText';

// One thing to tick off. The box changes shape as well as colour, so it reads without colour.
export function CheckRow({
  label,
  checked,
  disabled = false,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  const { colors, space } = useAppTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={() => onChange(!checked)}
      style={({ pressed }) => ({
        minHeight: touchTarget,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        opacity: disabled ? 0.45 : pressed ? 0.7 : 1,
      })}
    >
      <Ionicons
        name={checked ? 'checkmark-circle' : 'ellipse-outline'}
        size={26}
        color={checked ? colors.accent2 : colors.text2}
      />
      <AppText style={{ flex: 1 }} color={checked ? 'text2' : 'text'}>
        {label}
      </AppText>
    </Pressable>
  );
}
