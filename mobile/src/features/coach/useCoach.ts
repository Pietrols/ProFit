import { useCallback, useEffect, useMemo, useState } from 'react';
import { jsonSetting, type JsonSetting } from '@/lib/storage/jsonSetting';
import { kvStore } from '@/lib/storage/local';
import { useAuth, useAuthStore } from '../auth/AuthProvider';
import { coachApi, type ChatTurn } from './api';

export function useCoach() {
  const auth = useAuthStore();
  const state = useAuth();
  const profile = state.status === 'signedIn' ? (state.me?.profile ?? null) : null;
  const api = useMemo(() => coachApi(auth.api), [auth]);
  return {
    api,
    userId: state.status === 'signedIn' ? state.userId : null,
    enabled: profile?.coachEnabled ?? false,
    tone: profile?.coachTone ?? 'friendly',
    save: auth.updateProfile,
  };
}

const isTurn = (value: unknown): value is ChatTurn =>
  typeof value === 'object' &&
  value !== null &&
  ['user', 'assistant'].includes((value as ChatTurn).role) &&
  typeof (value as ChatTurn).content === 'string';
const listOf =
  <T>(check: (value: unknown) => value is T) =>
  (value: unknown): value is T[] =>
    Array.isArray(value) && value.every(check);
const isText = (value: unknown): value is string => typeof value === 'string';

// The conversation stays on this phone. Only the last few turns are sent, with the next question.
export const chatSetting = (userId: string) =>
  jsonSetting<ChatTurn[]>(kvStore, `profit.coach.chat.${userId}`, [], listOf(isTurn));
export const declinedSetting = (userId: string) =>
  jsonSetting<string[]>(kvStore, `profit.coach.declined.${userId}`, [], listOf(isText));
export type SavedCheckIn = { date: string; message: string };
const NO_CHECK_IN: SavedCheckIn = { date: '', message: '' };
const isCheckIn = (value: unknown): value is SavedCheckIn =>
  typeof value === 'object' &&
  value !== null &&
  isText((value as SavedCheckIn).date) &&
  isText((value as SavedCheckIn).message);
export const dailySetting = (userId: string) =>
  jsonSetting(kvStore, `profit.coach.daily.${userId}`, NO_CHECK_IN, isCheckIn);
export const weeklySetting = (userId: string) =>
  jsonSetting(kvStore, `profit.coach.weekly.${userId}`, NO_CHECK_IN, isCheckIn);

export const MAX_TURNS_KEPT = 40;
export const TURNS_SENT = 8;
export const MAX_DECLINED = 30;

// A value from the phone's storage as React state. null until it has been read.
export function useStored<T>(
  userId: string | null,
  settingFor: (userId: string) => JsonSetting<T>,
): [T | null, (value: T) => void] {
  const [stored, setStored] = useState<{ user: string; value: T } | null>(null);
  useEffect(() => {
    if (!userId) return;
    let current = true;
    void settingFor(userId)
      .read()
      .then((value) => current && setStored({ user: userId, value }));
    return () => {
      current = false;
    };
  }, [settingFor, userId]);
  const write = useCallback(
    (value: T) => {
      if (!userId) return;
      setStored({ user: userId, value });
      void settingFor(userId)
        .write(value)
        .catch(() => undefined);
    },
    [settingFor, userId],
  );
  return [stored && stored.user === userId ? stored.value : null, write];
}
