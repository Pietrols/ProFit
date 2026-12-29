import type { ReportReason } from './api';

// Shown before a profile can be public. The server keeps the date of agreement.
export const COMMUNITY_RULES = [
  'Be decent. No insults, hate, threats or sexual content.',
  'Share only what is yours to share. No photos of other people without their yes.',
  'No dangerous advice: no drugs, starving, or training through injury.',
  'No adverts or spam.',
];

export const REPORT_REASONS: { value: ReportReason; label: string }[] = [
  { value: 'offensive', label: 'Rude or hateful' },
  { value: 'unsafe', label: 'Unsafe advice' },
  { value: 'spam', label: 'Spam' },
  { value: 'other', label: 'Something else' },
];
