// IngestClient implemented directly on PostgreSQL: run bookkeeping, batch ingest and the
// expiry sweep that follows every finished run.

import { getIngestConfig, type IngestConfig } from '../config.js';
import type { Db } from '../db/connect.js';
import type {
  ConnectorRunFinishRequest,
  ConnectorRunStartRequest,
  ConnectorRunStartResponse,
  IngestBatchRequest,
  IngestBatchResponse,
} from '../domain/index.js';
import { sweepOnce } from '../freshness/cleanup.js';
import type { IngestClient } from './client.js';
import { IngestService } from './service.js';

export interface DbIngestClientOptions {
  config?: IngestConfig;
  /** Clock used for age checks and timestamps. Defaults to the system clock. */
  clock?: () => Date;
}

export class DbIngestClient implements IngestClient {
  private readonly config: IngestConfig;
  private readonly clock: () => Date;
  private readonly service: IngestService;

  constructor(
    private readonly db: Db,
    opts: DbIngestClientOptions = {},
  ) {
    this.config = opts.config ?? getIngestConfig();
    this.clock = opts.clock ?? (() => new Date());
    this.service = new IngestService(db, this.config, this.clock);
  }

  async startRun(req: ConnectorRunStartRequest): Promise<ConnectorRunStartResponse> {
    const inserted = await this.db.query<{ id: string }>(
      `insert into public.connector_runs (connector_id, instance_key, mode, started_at)
       values ($1, $2, $3, $4) returning id`,
      [req.connector_id, req.instance_key, req.mode, this.clock().toISOString()],
    );
    const instance = await this.db.query<{
      cursor_json: { cursor?: string; since?: string } | null;
    }>(
      'select cursor_json from public.source_instances where connector_id = $1 and instance_key = $2',
      [req.connector_id, req.instance_key],
    );
    const cursor = instance.rows[0]?.cursor_json ?? null;
    return {
      run_id: inserted.rows[0]!.id,
      state: { cursor: cursor?.cursor ?? null, since: cursor?.since ?? null },
    };
  }

  async submitBatch(req: IngestBatchRequest): Promise<IngestBatchResponse> {
    const result = await this.service.ingest(req);
    return { ...result, batch_id: req.batch_id };
  }

  async finishRun(req: ConnectorRunFinishRequest): Promise<void> {
    const run = await this.db.query<{ connector_id: string; instance_key: string }>(
      'select connector_id, instance_key from public.connector_runs where id = $1',
      [req.run_id],
    );
    const row = run.rows[0];
    if (!row) throw new Error(`Unknown run: ${req.run_id}`);

    const now = this.clock().toISOString();
    await this.db.query(
      `update public.connector_runs
          set finished_at = $2, status = $3, stats_json = $4, error_log = $5
        where id = $1`,
      [req.run_id, now, req.status, JSON.stringify(req.stats), req.error_log ?? null],
    );

    const succeeded = req.status === 'success' || req.status === 'partial';
    await this.db.query(
      `update public.source_instances
          set cursor_json = $3,
              last_run_at = $4::timestamptz,
              last_success_at = case when $5::boolean then $4::timestamptz else last_success_at end
        where connector_id = $1 and instance_key = $2`,
      [row.connector_id, row.instance_key, JSON.stringify(req.next_state), now, succeeded],
    );

    // Sweep stale jobs. Errors are logged and do not fail the run, which already finished.
    try {
      await sweepOnce(this.db, {
        maxAgeDays: this.config.maxJobAgeDays,
        chatMaxAgeDays: this.config.maxChatJobAgeDays,
        batchSize: this.config.cleanupBatchSize,
        now: this.clock(),
      });
    } catch (err) {
      console.error('cleanup_old_jobs failed', err);
    }
  }
}
