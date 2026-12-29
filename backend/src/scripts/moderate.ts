import { loadConfig } from '../config.js';
import { openReports, resolveReport, type Verdict } from '../community/safety.js';
import { createDatabase } from '../db/client.js';

// Handles reports from the server's command line:
//   node dist/scripts/moderate.js                          list open reports
//   node dist/scripts/moderate.js close <report>           nothing wrong, or handled another way
//   node dist/scripts/moderate.js remove-share <report>    delete what was shared
//   node dist/scripts/moderate.js remove-person <report>   hide the person from the community
const VERDICTS: readonly string[] = ['close', 'remove-share', 'remove-person'];
const [action = 'list', reportId] = process.argv.slice(2);
const database = createDatabase(loadConfig().DATABASE_URL);
try {
  if (action === 'list') {
    const open = await openReports(database.db);
    if (!open.length) console.log('No open reports.');
    for (const report of open) {
      console.log(`\n${report.createdAt.toISOString()}  ${report.kind}  ${report.reason}`);
      console.log(`report: ${report.id}`);
      console.log(`said:   ${JSON.stringify(report.excerpt)}`);
      if (report.note) console.log(`note:   ${JSON.stringify(report.note)}`);
    }
  } else if (VERDICTS.includes(action) && reportId) {
    await resolveReport(database.db, reportId, action as Verdict, new Date());
    console.log('Done.');
  } else {
    console.error(
      'Use: moderate [list] | close <report> | remove-share <report> | remove-person <report>',
    );
    process.exitCode = 2;
  }
} finally {
  await database.close();
}
