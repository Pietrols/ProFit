import { ApiError } from '../../lib/api/errors';
import type { Problem } from './problem';

// Problems wait on the phone until they can be sent, because the app may be about to close. Writing is
// immediate; sending happens at a calmer moment, usually the next start.

type Store = {
  readNow(key: string): string | null;
  writeNow(key: string, value: string): void;
};
const KEY = 'profit.problems';
const MOST_KEPT = 5;

export function createProblemLog(store: Store) {
  function read(): Problem[] {
    try {
      const value: unknown = JSON.parse(store.readNow(KEY) ?? '[]');
      return Array.isArray(value) ? (value as Problem[]) : [];
    } catch {
      return [];
    }
  }
  const write = (problems: Problem[]) => store.writeNow(KEY, JSON.stringify(problems));
  let sending = false;

  return {
    // Never throws: a failure here must not hide the first one. The same problem is kept once.
    add(problem: Problem): void {
      try {
        const waiting = read();
        const same = ({ type, stack }: Problem) => type === problem.type && stack === problem.stack;
        if (!waiting.some(same)) write([...waiting, problem].slice(-MOST_KEPT));
      } catch {
        // Storage is broken too. There is nowhere left to write it.
      }
    },
    async send(post: (problem: Problem) => Promise<unknown>): Promise<void> {
      if (sending) return;
      sending = true;
      try {
        for (const problem of read()) {
          try {
            await post(problem);
          } catch (error) {
            // A report the server refuses would be refused forever. Anything else can wait.
            if (!(error instanceof ApiError && error.status === 400)) return;
          }
          write(read().filter(({ at }) => at !== problem.at));
        }
      } finally {
        sending = false;
      }
    },
    read,
  };
}
