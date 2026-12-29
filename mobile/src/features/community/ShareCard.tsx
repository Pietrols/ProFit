import { router } from 'expo-router';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { formatDay, localDay } from '@/lib/dates';
import type { ShareSummary } from './api';
import { PersonRow } from './PersonRow';

const plural = (count: number, word: string) => `${count} ${count === 1 ? word : `${word}s`}`;
export const shareFacts = ({ kind, days, exercises, likes }: ShareSummary) =>
  [
    kind === 'plan' ? `Plan, ${plural(days, 'day')}` : 'One workout',
    plural(exercises, 'exercise'),
    likes ? plural(likes, 'like') : null,
  ]
    .filter(Boolean)
    .join(' · ');

export function ShareCard({
  share,
  showAuthor = true,
}: {
  share: ShareSummary;
  showAuthor?: boolean;
}) {
  const shared = formatDay(localDay(new Date(share.createdAt)), localDay(new Date()));
  return (
    <Card>
      {showAuthor ? <PersonRow person={share.author} detail={shared} /> : null}
      <AppText variant="title">{share.title}</AppText>
      <AppText color="text2">{shareFacts(share)}</AppText>
      {share.note ? <AppText>{share.note}</AppText> : null}
      <Button
        label={`Open ${share.title}`}
        variant="secondary"
        onPress={() => router.push({ pathname: '/community/share/[id]', params: { id: share.id } })}
      />
    </Card>
  );
}
