import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { createDatabase, migrate, type Database, type Driver } from '../../../lib/db/database';
import { migrations } from '../../../lib/db/migrations';
import { nodeDriver, testDatabase } from '../../../lib/db/__tests__/nodeDriver';
import { deleteWeight, listWeights, saveWeight } from '../../weight/weightLog';
import { syncedCollections } from '../collections';
import { createSyncEngine } from '../engine';
import { fakeSyncServer } from './fakeSyncServer';

// Kills the app at every database call of a sync run, opens the same file again and finishes the job.
// Nothing may be lost, doubled or stuck, wherever it stopped.

const PETER = '0b9f3c2e-1d2a-4c5b-8e9f-0a1b2c3d4e5f';
const folder = mkdtempSync(join(tmpdir(), 'profit-crash-'));
afterAll(() => rmSync(folder, { recursive: true, force: true }));
const at = (minute: number) => new Date(Date.UTC(2026, 9, 7, 8, minute));

// Passes calls through until its budget is spent, then behaves like a process that is gone: the
// connection closes with its open transaction unfinished, and every later call fails.
function mortal(
  file: string,
  budget: number,
  onSpent: () => void,
): Driver & { calls: () => number } {
  const inner = nodeDriver(file);
  let calls = 0;
  const live = <T>(call: () => Promise<T>): Promise<T> => {
    calls += 1;
    if (calls > budget) {
      if (inner.raw.isOpen) inner.raw.close();
      return Promise.reject(new Error('the app was killed'));
    }
    return call().finally(() => {
      if (calls === budget) onSpent();
    });
  };
  return {
    calls: () => calls,
    exec: (sql) => live(() => inner.exec(sql)),
    run: (sql, params) => live(() => inner.run(sql, params)),
    all: <T>(sql: string, params: (string | number | null)[]) =>
      live(() => inner.all<T>(sql, params)),
  };
}

const engineFor = (db: Database, server: ReturnType<typeof fakeSyncServer>) =>
  createSyncEngine({
    db,
    api: server.clientFor(PETER),
    collections: syncedCollections,
    now: () => at(59),
  });
const seen = async (db: Database) =>
  (await listWeights(db, PETER)).map(({ date, weightKg }) => `${date} ${weightKg}`).sort();

// A phone with a new, an edited and a deleted entry waiting, and a server with news of its own.
async function scene(name: string) {
  const server = fakeSyncServer();
  const file = join(folder, `${name}.db`);
  const db = createDatabase(nodeDriver(file));
  await migrate(db, migrations);
  await saveWeight(db, PETER, { date: '2026-10-01', weightKg: 80 }, at(1));
  await saveWeight(db, PETER, { date: '2026-10-02', weightKg: 81 }, at(1));
  const engine = engineFor(db, server);
  await engine.setUser(PETER);
  await engine.sync();

  const other = await testDatabase();
  const otherEngine = engineFor(other, server);
  await otherEngine.setUser(PETER);
  await saveWeight(other, PETER, { date: '2026-10-05', weightKg: 85 }, at(2));
  await otherEngine.sync();

  await saveWeight(db, PETER, { date: '2026-10-01', weightKg: 79 }, at(3));
  await saveWeight(db, PETER, { date: '2026-10-03', weightKg: 82 }, at(3));
  const second = (await listWeights(db, PETER)).find(({ date }) => date === '2026-10-02')!;
  await deleteWeight(db, PETER, second.date, at(3));
  return { server, file };
}
const EXPECTED = ['2026-10-01 79', '2026-10-03 82', '2026-10-05 85'];

// A request may leave the phone in its last moment, or never leave it. Both happen.
async function dieAfter(calls: number, lastRequest: 'sent' | 'not sent') {
  const { server, file } = await scene(`stop-${calls}-${lastRequest}`);
  if (lastRequest === 'not sent' && calls === 0) server.state.online = false;
  const driver = mortal(file, calls, () => {
    if (lastRequest === 'not sent') server.state.online = false;
  });
  const engine = engineFor(createDatabase(driver), server);
  await engine
    .setUser(PETER)
    .then(() => engine.sync())
    .catch(() => undefined);
  const survived = driver.calls() <= calls;
  server.state.online = true;

  const db = createDatabase(nodeDriver(file));
  await migrate(db, migrations);
  expect(await db.first('PRAGMA integrity_check'), `stop ${calls}`).toEqual({
    integrity_check: 'ok',
  });
  const again = engineFor(db, server);
  await again.setUser(PETER);
  await again.sync();
  expect(await seen(db), `stopped at call ${calls}`).toEqual(EXPECTED);
  expect(again.getStatus(), `stopped at call ${calls}`).toMatchObject({
    pending: 0,
    problem: null,
  });

  const fresh = await testDatabase();
  const freshEngine = engineFor(fresh, server);
  await freshEngine.setUser(PETER);
  await freshEngine.sync();
  expect(await seen(fresh), `server after stop ${calls}`).toEqual(EXPECTED);
  return survived;
}

describe('a crash during sync', () => {
  it.each(['sent', 'not sent'] as const)(
    'never loses, doubles or strands an entry, with the last request %s',
    async (lastRequest) => {
      let calls = 0;
      while (!(await dieAfter(calls, lastRequest))) calls += 1;
      expect(calls).toBeGreaterThan(20); // The loop really did stop inside the run.
    },
    60_000,
  );
});
