// npm run ingest -- --sources <manifest.json> [--now <ISO>] [--mode <mode>]

import { connect } from '../db/connect.js';
import type { ConnectorRunMode } from '../domain/index.js';
import { DbIngestClient } from '../ingest/db-client.js';
import { runSources } from '../sources/run-sources.js';
import { assertKnown, clockFrom, parseFlags } from './args.js';

const MODES: ConnectorRunMode[] = [
  'incremental_sync',
  'full_backfill',
  'healthcheck',
  'dry_run',
  'reindex',
];

async function main(): Promise<void> {
  const flags = parseFlags(process.argv.slice(2));
  assertKnown(flags, ['sources', 'now', 'mode']);
  const manifestPath = flags.get('sources');
  if (!manifestPath) throw new Error('--sources <manifest.json> is required');
  const mode = (flags.get('mode') ?? 'incremental_sync') as ConnectorRunMode;
  if (!MODES.includes(mode)) throw new Error(`--mode must be one of: ${MODES.join(', ')}`);

  const clock = clockFrom(flags);
  const db = await connect();
  try {
    const ingest = new DbIngestClient(db, { clock });
    const outcomes = await runSources({ db, ingest, manifestPath, mode });
    for (const o of outcomes) {
      const s = o.stats
        ? `fetched=${o.stats.fetched} normalized=${o.stats.normalized} submitted=${o.stats.submitted} errors=${o.stats.errors}`
        : '';
      console.log(`${o.status.padEnd(8)} ${o.connector_id}:${o.instance_key} ${s}${o.error ? ` error=${o.error.split('\n')[0]}` : ''}`);
    }
    if (outcomes.some((o) => o.status === 'failure')) process.exitCode = 1;
  } finally {
    await db.end();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
