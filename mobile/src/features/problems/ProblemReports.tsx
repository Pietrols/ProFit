import Constants from 'expo-constants';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { kvStore } from '@/lib/storage/local';
import { useAuth, useAuthStore } from '../auth/AuthProvider';
import { describeProblem, type Problem, type Where } from './problem';
import { createProblemLog } from './problemLog';

const log = createProblemLog(kvStore);
const where: Where = {
  app: Constants.expoConfig?.version ?? 'unknown',
  platform: `${Platform.OS} ${Platform.Version ?? ''}`.trim(),
};

export const noteProblem = (error: unknown, fatal: boolean) =>
  log.add(describeProblem(error, { fatal, now: new Date(), where }));

// React Native's last stop for errors nobody caught. Its own handler still runs afterwards, so the
// red screen in development and the crash in production stay as they are.
type Handler = (error: unknown, isFatal?: boolean) => void;
type ErrorUtils = { getGlobalHandler(): Handler; setGlobalHandler(handler: Handler): void };
let watching = false;
export function watchForProblems() {
  const utils = (globalThis as { ErrorUtils?: ErrorUtils }).ErrorUtils;
  if (watching || !utils) return;
  watching = true;
  const previous = utils.getGlobalHandler();
  utils.setGlobalHandler((error, isFatal) => {
    noteProblem(error, !!isFatal);
    previous(error, isFatal);
  });
}

// Sends what is waiting once someone is signed in, and again whenever the app comes back.
export function ProblemReports() {
  const { api } = useAuthStore();
  const signedIn = useAuth().status === 'signedIn';
  useEffect(() => {
    if (!signedIn) return;
    const send = () => void log.send((problem: Problem) => api.post('/app-errors', problem));
    send();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') send();
    });
    return () => subscription.remove();
  }, [api, signedIn]);
  return null;
}
