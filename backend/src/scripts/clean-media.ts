import { loadConfig } from '../config.js';
import { createDatabase } from '../db/client.js';
import { cleanMedia } from '../media/cleanup.js';

// Run once a day on the server (see docs/DEPLOY.md): removes photos nothing uses any more.
const config = loadConfig();
const database = createDatabase(config.DATABASE_URL);
try {
  const { rows, files } = await cleanMedia(database.db, config.MEDIA_DIR, new Date());
  console.log(`Removed ${rows} unused photos and ${files} stray files.`);
} finally {
  await database.close();
}
