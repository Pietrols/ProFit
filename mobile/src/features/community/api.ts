import type { ApiClient } from '../../lib/api/client';
import type { Goal } from '../profile/types';
import type { Bundle } from './bundle';

// The community endpoints. Mirrors backend/src/routes/community.ts.

export type Author = { id: string; name: string; avatarUrl: string | null; photoId: string | null };
export type ShareSummary = {
  id: string;
  kind: 'plan' | 'workout';
  title: string;
  note: string;
  createdAt: string;
  author: Author;
  likes: number;
  liked: boolean;
  mine: boolean;
  days: number;
  exercises: number;
};
export type Share = ShareSummary & { content: Bundle };
export type PublicProfile = {
  isPublic: boolean;
  showGoal: boolean;
  bio: string;
  photoId: string | null;
  rulesAccepted: boolean;
};
export type ReportReason = 'offensive' | 'unsafe' | 'spam' | 'other';
// A share or a person is on the server. A coach answer is only on this phone, so its text goes along.
export type ReportSubject =
  { kind: 'share' | 'person'; targetId: string } | { kind: 'coach'; text: string };
export type Report = ReportSubject & { id: string; reason: ReportReason; note: string };
export type BlockedPerson = { id: string; name: string };
export type Person = Author & {
  bio: string;
  goal: Goal | null;
  followers: number;
  following: boolean;
  mine: boolean;
};
export type FeedFilter = {
  scope: 'everyone' | 'following';
  kind: 'plan' | 'workout' | null;
  q: string;
};
export type FeedPage = { items: ShareSummary[]; next: string | null };

export function feedPath({ scope, kind, q }: FeedFilter, cursor: string | null): string {
  const params = new URLSearchParams({ scope });
  if (kind) params.set('kind', kind);
  if (q.trim()) params.set('q', q.trim());
  if (cursor) params.set('cursor', cursor);
  return `/community/feed?${params.toString()}`;
}

export const communityApi = (api: ApiClient) => ({
  profile: () => api.get<PublicProfile>('/community/profile'),
  saveProfile: (profile: PublicProfile) =>
    api.request<PublicProfile>('PUT', '/community/profile', { body: profile }),
  feed: (filter: FeedFilter, cursor: string | null) => api.get<FeedPage>(feedPath(filter, cursor)),
  share: (id: string) => api.get<Share>(`/community/shares/${id}`),
  post: (share: Pick<Share, 'id' | 'kind' | 'title' | 'note' | 'content'>) =>
    api.post<Share>('/community/shares', share),
  remove: (id: string) => api.request<void>('DELETE', `/community/shares/${id}`),
  like: (id: string, on: boolean) =>
    api.request<Pick<ShareSummary, 'likes' | 'liked'>>(
      on ? 'PUT' : 'DELETE',
      `/community/shares/${id}/like`,
    ),
  person: (id: string) =>
    api.get<{ person: Person; shares: ShareSummary[] }>(`/community/people/${id}`),
  follow: (id: string, on: boolean) =>
    api.request<{ following: boolean }>(on ? 'PUT' : 'DELETE', `/community/people/${id}/follow`),
  blocked: () => api.get<{ people: BlockedPerson[] }>('/community/blocks'),
  block: (id: string, on: boolean) =>
    api.request<void>(on ? 'PUT' : 'DELETE', `/community/people/${id}/block`),
  report: (report: Report) => api.post<void>('/community/reports', report),
});
