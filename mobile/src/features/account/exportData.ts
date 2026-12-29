import type { ApiClient } from '../../lib/api/client';

// Where a copy of someone's data can be written. files.native.ts asks for a folder on the phone, and
// files.ts downloads through the browser.

export type ExportFolder = {
  save(name: string, content: string, type: string): Promise<void>;
  // Null when this device keeps no photos.
  savePhoto: ((name: string, sourceUri: string) => Promise<void>) | null;
};
type AccountExport = { exportedAt: string; photos: { id: string }[] };
export type ExportResult = { photos: number; missing: number };

type Input = {
  api: Pick<ApiClient, 'request'>;
  folder: ExportFolder;
  photoUri: (id: string) => Promise<string | null>;
};

// Writes one readable file with everything the server holds, and the photos next to it.
export async function exportData({ api, folder, photoUri }: Input): Promise<ExportResult> {
  const data = await api.request<AccountExport>('GET', '/me/export', { timeoutMs: 60_000 });
  const day = data.exportedAt.slice(0, 10);
  await folder.save(`profit-${day}.json`, JSON.stringify(data, null, 2), 'application/json');
  const result = { photos: 0, missing: 0 };
  if (!folder.savePhoto) return { ...result, missing: data.photos.length };
  for (const { id } of data.photos) {
    const uri = await photoUri(id);
    if (uri) {
      await folder.savePhoto(`profit-photo-${id}.jpg`, uri);
      result.photos += 1;
    } else result.missing += 1;
  }
  return result;
}
