import type { ExportFolder } from './exportData';

// The web preview has no photos of its own, so it downloads only the data file.
export async function chooseFolder(): Promise<ExportFolder | null> {
  return {
    async save(name, content, type) {
      const url = URL.createObjectURL(new Blob([content], { type }));
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      link.click();
      URL.revokeObjectURL(url);
    },
    savePhoto: null,
  };
}
