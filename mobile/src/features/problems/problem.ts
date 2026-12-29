// Turns an unexpected error into a report that helps fix it without telling anything about the user.
// Mirrors backend/src/routes/appErrors.ts.

export type Problem = {
  type: string;
  message: string | null;
  stack: string;
  fatal: boolean;
  at: string;
  app: string;
  platform: string;
};
export type Where = { app: string; platform: string };

// These messages are written by the JavaScript engine and name code, not content. Any other message
// could quote what someone typed, so it stays on the phone.
const SAFE_MESSAGES = new Set(['TypeError', 'RangeError', 'ReferenceError']);
const FRAMES = 12;

export function describeProblem(
  error: unknown,
  { fatal, now, where }: { fatal: boolean; now: Date; where: Where },
): Problem {
  const known = error instanceof Error ? error : null;
  const type = known && /^[A-Za-z]{1,40}$/.test(known.name) ? known.name : 'Error';
  return {
    type,
    message: known && SAFE_MESSAGES.has(type) ? known.message.slice(0, 200) : null,
    stack: codeLines(known?.stack ?? ''),
    fatal,
    at: now.toISOString(),
    ...where,
  };
}

// Only the lines that name a place in the code: "at Home (index.bundle:1:20)" or "Home@index:1:20".
// The first line of a stack repeats the message, which may run over several lines.
function codeLines(stack: string): string {
  return stack
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => /^at .+/.test(line) || /^[\w$.<>]*@\S+:\d+:\d+$/.test(line))
    .slice(0, FRAMES)
    .map((line) => line.slice(0, 200))
    .join('\n');
}
