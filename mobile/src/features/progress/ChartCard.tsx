import type { ReactNode } from 'react';
import { AppText } from '@/ui/AppText';
import { Card } from '@/ui/Card';

// Title, the number that matters, then the drawing. Without data it says how to get some.
export function ChartCard({
  title,
  headline,
  detail,
  empty,
  children,
}: {
  title: string;
  headline: string | null;
  detail?: string | null;
  empty: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <AppText variant="label" color="text2">
        {title}
      </AppText>
      {headline ? (
        <>
          <AppText variant="stat" accessibilityLiveRegion="polite">
            {headline}
          </AppText>
          {detail ? <AppText color="text2">{detail}</AppText> : null}
          {children}
        </>
      ) : (
        <AppText color="text2">{empty}</AppText>
      )}
    </Card>
  );
}
