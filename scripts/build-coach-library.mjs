// Writes the exercise list the server checks coach plans against, from the app's own library.
// Run after changing the library: node scripts/build-coach-library.mjs
import { readFile, writeFile } from 'node:fs/promises';

const source = new URL('../mobile/src/features/exercises/data/library.json', import.meta.url);
const target = new URL('../backend/src/coach/library.json', import.meta.url);
const { exercises } = JSON.parse(await readFile(source, 'utf8'));
const rows = exercises.map(({ id, name, equipment, primary, tracking, common }) => ({
  id,
  name,
  equipment,
  primary,
  tracking,
  common,
}));
await writeFile(target, `[\n${rows.map((row) => `  ${JSON.stringify(row)}`).join(',\n')}\n]\n`);
console.log(`Wrote ${rows.length} exercises.`);
