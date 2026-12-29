import { AppText } from '@/ui/AppText';
import { CheckRow } from '@/ui/CheckRow';
import { COMMUNITY_RULES } from './rules';

// Wherever a profile can become public, this stands in front until the rules were accepted once.
export function RulesAgreement({
  agreed,
  disabled,
  onChange,
}: {
  agreed: boolean;
  disabled: boolean;
  onChange: (agreed: boolean) => void;
}) {
  return (
    <>
      <AppText variant="title">Community rules</AppText>
      {COMMUNITY_RULES.map((rule) => (
        <AppText key={rule}>• {rule}</AppText>
      ))}
      <AppText color="text2">
        Anyone can report what breaks them. We can remove it, and hide a profile that keeps doing
        it.
      </AppText>
      <CheckRow
        label="I will follow the community rules"
        checked={agreed}
        disabled={disabled}
        onChange={onChange}
      />
    </>
  );
}
