import { router, type Href } from 'expo-router';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';
import { localDay } from '@/lib/dates';
import { kvStore } from '@/lib/storage/local';
import { useAuth } from '../auth/AuthProvider';
import { useSyncContext, useSyncStatus } from '../sync/SyncProvider';
import { planReminders } from './planReminders';
import { onReminderOpened, reminderPort } from './port';
import { readReminderState } from './reminderState';
import { createReminderSync } from './reconcile';
import { reminderSetting, type ReminderKind, type ReminderSettings } from './reminderSettings';

const DESTINATIONS: Record<ReminderKind, Href> = {
  workout: '/',
  meals: '/food',
  streak: '/',
  weekly: '/progress',
  coach: '/',
};

type Value = {
  settings: ReminderSettings | null;
  save(settings: ReminderSettings): Promise<void>;
  replan(): void;
};
const Context = createContext<Value | null>(null);

// Plans the phone's reminders again whenever something that matters may have changed: sign-in,
// coming back to the app, a local edit or a sync.
export function Reminders({ children }: { children: ReactNode }) {
  const { db } = useSyncContext();
  const auth = useAuth();
  const { syncing, pending } = useSyncStatus();
  const userId = auth.status === 'signedIn' ? auth.userId : null;
  const daysPerWeek = auth.status === 'signedIn' ? (auth.me?.profile.daysPerWeek ?? null) : null;
  const coachOn = auth.status === 'signedIn' && !!auth.me?.profile.coachEnabled;
  const signedOut = auth.status === 'signedOut';
  const apply = useMemo(() => createReminderSync(reminderPort), []);
  const [loaded, setLoaded] = useState<{ user: string; settings: ReminderSettings } | null>(null);
  const [revision, setRevision] = useState(0);
  const replan = useCallback(() => setRevision((value) => value + 1), []);
  const settings = loaded && loaded.user === userId ? loaded.settings : null;

  useEffect(() => {
    if (!userId) return;
    let current = true;
    void reminderSetting(kvStore, userId)
      .read()
      .then((value) => current && setLoaded({ user: userId, settings: value }));
    return () => {
      current = false;
    };
  }, [userId]);

  useEffect(() => {
    if (signedOut) void apply([]).catch(() => undefined);
  }, [apply, signedOut]);

  useEffect(() => {
    if (!userId || !settings || syncing) return;
    let current = true;
    const now = new Date();
    void readReminderState(db, userId, localDay(now), { daysPerWeek, coachOn })
      .then((state) => (current ? apply(planReminders(settings, state, now)) : undefined))
      .catch(() => undefined); // The next change or return to the app tries again.
    return () => {
      current = false;
    };
  }, [apply, coachOn, daysPerWeek, db, pending, revision, settings, syncing, userId]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') replan();
    });
    return () => subscription.remove();
  }, [replan]);

  useEffect(() => {
    if (userId) return onReminderOpened((kind) => router.navigate(DESTINATIONS[kind] ?? '/'));
  }, [userId]);

  const save = useCallback(
    async (next: ReminderSettings) => {
      if (!userId) throw new Error('Sign in to change reminders.');
      await reminderSetting(kvStore, userId).write(next);
      setLoaded({ user: userId, settings: next });
    },
    [userId],
  );
  return <Context.Provider value={{ settings, save, replan }}>{children}</Context.Provider>;
}

export function useReminders() {
  const value = useContext(Context);
  if (!value) throw new Error('useReminders must be used inside Reminders');
  return value;
}
