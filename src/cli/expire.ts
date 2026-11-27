// Explicit expiry run (there are no timers or schedules).
//
// npm run expire -- [--now <ISO>] [--max-age-days N] [--chat-max-age-days N]
//                   [--batch-size N] [--max-iterations N] [--dry-run]
//
// Omitted age caps use the SQL function defaults (10 days), not the environment variables.
// Exit codes: 0 done, 1 setup or query failure, 2 iteration cap hit with rows remaining.

import { connect } from '../db/connect.js';
import { estimateExpired, expireJobs } from '../freshness/cleanup.js';
import { assertKnown, clockFrom, parseFlags, positiveInt } from './args.js';

async function main(): Promise<void> {
  const flags = parseFlags(process.argv.slice(2), ['dry-run']);
  assertKnown(flags, ['now', 'max-age-days', 'chat-max-age-days', 'batch-size', 'max-iterations', 'dry-run']);
  const now = clockFrom(flags)();
  const maxAgeDays = positiveInt(flags, 'max-age-days');
  const chatMaxAgeDays = positiveInt(flags, 'chat-max-age-days');
  const batchSize = positiveInt(flags, 'batch-size') ?? 5000;
  const maxIterations = positiveInt(flags, 'max-iterations') ?? 50;

  const db = await connect();
  try {
    if (flags.has('dry-run')) {
      const counts = await estimateExpired(db, { maxAgeDays, chatMaxAgeDays, now });
      console.log(`[dry-run] approximate jobs older than threshold: other=${counts.other}, chat=${counts.chat}`);
      console.log('[dry-run] no rows deleted');
      return;
    }
    const result = await expireJobs(db, { maxAgeDays, chatMaxAgeDays, batchSize, maxIterations, now });
    console.log(`expired: deleted=${result.deleted} iterations=${result.iterations} now=${now.toISOString()}`);
    if (!result.drained) {
      console.warn(`Hit --max-iterations=${maxIterations} with rows still being deleted.`);
      process.exitCode = 2;
    }
  } finally {
    await db.end();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
