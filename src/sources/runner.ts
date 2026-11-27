import { randomUUID } from 'node:crypto';
import {
  INGEST_SCHEMA_VERSION,
  type ConnectorRunMode,
  type FetchState,
  type RunStats,
} from '../domain/index.js';
import type { IngestClient } from '../ingest/client.js';
import type { ConnectorContext, SourceConnector } from './connector.js';

export interface RunnerOptions {
  connector: SourceConnector;
  context: ConnectorContext;
  ingest: IngestClient;
  mode: ConnectorRunMode;
  initial_state?: FetchState;
  max_pages?: number;
}

export interface RunnerResult {
  status: 'success' | 'failure' | 'partial';
  stats: RunStats;
  next_state: FetchState;
  error?: string;
}

const DEFAULT_MAX_PAGES = 50;

export async function runConnector(opts: RunnerOptions): Promise<RunnerResult> {
  const { connector, ingest, mode } = opts;
  // Enrich context with mode so connectors that want to optimize per-mode
  // (e.g. Telegram fetching 1 message in dry_run) can. Single source of truth
  // — `opts.mode` always wins over anything the caller put on context.
  const context = { ...opts.context, mode };
  const manifest = connector.manifest();
  const logger = context.logger;
  const stats: RunStats = { fetched: 0, normalized: 0, submitted: 0, errors: 0 };

  if (mode === 'healthcheck') {
    const h = await connector.healthcheck(context);
    return {
      status: h.ok ? 'success' : 'failure',
      stats,
      next_state: opts.initial_state ?? { cursor: null, since: null },
      ...(h.ok ? {} : { error: h.message ?? 'healthcheck failed' }),
    };
  }

  let state: FetchState = opts.initial_state ?? { cursor: null, since: null };
  let pagesProcessed = 0;
  const maxPages = opts.max_pages ?? DEFAULT_MAX_PAGES;
  let lastError: string | undefined;

  try {
    while (pagesProcessed < maxPages) {
      pagesProcessed++;
      logger.info('fetching page', { page: pagesProcessed, state });
      const batch = await connector.fetch(context, state);
      stats.fetched += batch.items.length;

      if (batch.items.length === 0) {
        state = batch.next_state;
        if (!batch.more_available) break;
        continue;
      }

      const normalized = await connector.normalize(context, batch);
      stats.normalized += normalized.length;

      if (mode !== 'dry_run' && normalized.length > 0) {
        const batchId = randomUUID();
        const resp = await ingest.submitBatch({
          connector_id: manifest.connector_id,
          instance_key: context.instance_key,
          schema_version: INGEST_SCHEMA_VERSION,
          batch_id: batchId,
          jobs: normalized,
        });
        stats.submitted += resp.accepted;
        stats.errors += resp.rejected.length;
        if (resp.rejected.length > 0) {
          logger.warn('rejected items', { rejected: resp.rejected.slice(0, 10) });
        }
      }

      state = batch.next_state;
      if (!batch.more_available) break;
      if (mode === 'incremental_sync' && pagesProcessed >= 5) {
        // Limit incremental runs to a few pages — full backfill mode walks further.
        break;
      }
    }
  } catch (err) {
    stats.errors++;
    lastError = err instanceof Error ? `${err.message}\n${err.stack ?? ''}` : String(err);
    logger.error('connector run failed', { error: lastError });
    return { status: 'failure', stats, next_state: state, error: lastError };
  }

  return { status: stats.errors > 0 ? 'partial' : 'success', stats, next_state: state };
}
