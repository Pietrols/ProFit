import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Badge } from './BadgesCard';
import { milestoneMessage, milestoneTitle, type Milestone } from './milestones';

export function CelebrationCard({
  milestone,
  dismiss,
}: {
  milestone: Milestone;
  dismiss: () => void;
}) {
  return (
    <Card>
      <AppText variant="label" color="accent2" accessibilityLiveRegion="polite">
        New badge
      </AppText>
      <Badge icon="ribbon" title={milestoneTitle(milestone)} detail={milestoneMessage(milestone)} />
      <Button label="Nice" onPress={dismiss} />
    </Card>
  );
}
