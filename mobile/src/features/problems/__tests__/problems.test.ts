import { describe, expect, it, vi } from 'vitest';
import { ApiError, NetworkError } from '../../../lib/api/errors';
import { describeProblem, type Problem } from '../problem';
import { createProblemLog } from '../problemLog';

const where = { app: '1.0.0 (3)', platform: 'android 36' };
const now = new Date('2026-12-29T10:00:00Z');
const describe_ = (error: unknown) => describeProblem(error, { fatal: true, now, where });

describe('describing a problem', () => {
  it('keeps the place in the code and an engine message', () => {
    const error = new TypeError('undefined is not a function');
    error.stack =
      'TypeError: undefined is not a function\n    at Home (index.bundle:1:20)\n    at b';
    expect(describe_(error)).toEqual({
      type: 'TypeError',
      message: 'undefined is not a function',
      stack: 'at Home (index.bundle:1:20)\nat b',
      fatal: true,
      at: '2026-12-29T10:00:00.000Z',
      ...where,
    });
  });

  it('leaves out anything the user may have typed', () => {
    const error = new Error('Cannot save "knee hurts\nsince Monday"');
    error.stack = `Error: ${error.message}\nHome@index.bundle:1:20`;
    const text = JSON.stringify(describe_(error));
    expect(text).not.toContain('knee');
    expect(text).not.toContain('Monday');
    expect(text).toContain('Home@index.bundle:1:20');
    expect(describe_(new SyntaxError('Unexpected token k in "knee"')).message).toBeNull();
    expect(describe_('just text')).toMatchObject({ type: 'Error', message: null, stack: '' });
  });
});

describe('the problem log', () => {
  function log() {
    const values = new Map<string, string>();
    const store = {
      readNow: (key: string) => values.get(key) ?? null,
      writeNow: (key: string, value: string) => void values.set(key, value),
    };
    return { values, store, problems: createProblemLog(store) };
  }
  const problem = (n: number): Problem => ({
    ...describe_(new Error('x')),
    stack: `at step${n}`,
    at: new Date(now.getTime() + n).toISOString(),
  });

  it('keeps the last five different problems, and survives broken storage', () => {
    const { problems, values } = log();
    for (const n of [1, 1, 2, 3, 4, 5, 6]) problems.add(problem(n));
    expect(problems.read().map(({ stack }) => stack)).toEqual(
      [2, 3, 4, 5, 6].map((n) => `at step${n}`),
    );
    values.set('profit.problems', 'not json');
    expect(problems.read()).toEqual([]);
    const broken = createProblemLog({
      readNow: () => null,
      writeNow: () => {
        throw new Error('disk full');
      },
    });
    expect(() => broken.add(problem(1))).not.toThrow();
  });

  it('sends each once, keeps them while offline and drops what the server refuses', async () => {
    const { problems } = log();
    [1, 2, 3].forEach((n) => problems.add(problem(n)));
    await problems.send(async () => {
      throw new NetworkError();
    });
    expect(problems.read()).toHaveLength(3);
    const post = vi.fn(async ({ stack }: Problem) => {
      if (stack === 'at step2') throw new ApiError(400, 'VALIDATION_FAILED', 'no');
    });
    await problems.send(post);
    expect(post).toHaveBeenCalledTimes(3);
    expect(problems.read()).toEqual([]);
  });
});
