import { expect, it, vi } from 'vitest';
import { exportData, type ExportFolder } from '../exportData';

const data = { exportedAt: '2026-12-29T10:00:00.000Z', photos: [{ id: 'a' }, { id: 'b' }] };
const api = { request: async <T>() => data as T };
const photoUri = async (id: string) => (id === 'a' ? 'file:///a.jpg' : null);

function folder(photos: boolean) {
  const save = vi.fn<ExportFolder['save']>(async () => undefined);
  const savePhoto = vi.fn(async () => undefined);
  return { save, savePhoto: photos ? savePhoto : null };
}

it('writes one dated file and the photos, and counts what it could not get', async () => {
  const target = folder(true);
  expect(await exportData({ api, folder: target, photoUri })).toEqual({ photos: 1, missing: 1 });
  const [name, content, type] = target.save.mock.calls[0]!;
  expect([name, type]).toEqual(['profit-2026-12-29.json', 'application/json']);
  expect(JSON.parse(content)).toEqual(data);
  expect(target.savePhoto).toHaveBeenCalledExactlyOnceWith('profit-photo-a.jpg', 'file:///a.jpg');
});

it('says photos are missing where the device keeps none', async () => {
  const target = folder(false);
  expect(await exportData({ api, folder: target, photoUri })).toEqual({ photos: 0, missing: 2 });
});
