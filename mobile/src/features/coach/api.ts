import type { ApiClient } from '../../lib/api/client';
import type { Nutrients } from '../nutrition/model';

// The coach endpoints. Mirrors backend/src/routes/coach.ts. An AI answer can take a while.
const PATIENCE_MS = 100_000;

export type CoachStatus = { available: boolean; enabled: boolean; remaining: number };
export type ChatTurn = { role: 'user' | 'assistant'; content: string };
export type CoachPlan = {
  title: string;
  reason: string;
  shape: 'cycle' | 'weekly';
  days: {
    name: string;
    weekday: number | null;
    restDay: boolean;
    exercises: {
      exerciseId: string;
      sets: number;
      targetReps: number | null;
      targetTimeSeconds: number | null;
      restSeconds: number;
    }[];
  }[];
};
export type CoachChange = {
  planExerciseId: string;
  action: 'adjust' | 'replace';
  sets: number | null;
  targetReps: number | null;
  targetTimeSeconds: number | null;
  restSeconds: number | null;
  exerciseId: string | null;
  reason: string;
};
export type CoachReview = { summary: string; changes: CoachChange[] };
export type FoodEstimate = Nutrients & { name: string; serving: string; note: string };

export const coachApi = (api: ApiClient) => {
  const post = <T>(path: string, body: object) =>
    api.request<T>('POST', `/coach/${path}`, { body, timeoutMs: PATIENCE_MS });
  return {
    status: () => api.get<CoachStatus>('/coach/status'),
    ask: (message: string, history: ChatTurn[]) =>
      post<{ reply: string }>('ask', { message, history }),
    plan: (request: string) => post<CoachPlan>('plan', { request }),
    review: (declined: string[]) => post<CoachReview>('review', { declined }),
    estimate: (food: string) => post<FoodEstimate>('estimate', { food }),
    checkIn: (kind: 'daily' | 'weekly') => post<{ message: string }>('checkin', { kind }),
  };
};
