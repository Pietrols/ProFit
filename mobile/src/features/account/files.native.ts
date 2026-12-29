import { Directory, File } from 'expo-file-system';
import type { ExportFolder } from './exportData';

// The system's own folder picker, so ProFit needs no storage permission. Null when it is closed.
export async function chooseFolder(): Promise<ExportFolder | null> {
  let folder: Directory;
  try {
    folder = await Directory.pickDirectoryAsync();
  } catch (error) {
    if (/cancel/i.test(String((error as { code?: unknown } | null)?.code ?? error))) return null;
    throw error;
  }
  return {
    async save(name, content, type) {
      folder.createFile(name, type).write(content);
    },
    async savePhoto(name, sourceUri) {
      folder.createFile(name, 'image/jpeg').write(await new File(sourceUri).bytes());
    },
  };
}
