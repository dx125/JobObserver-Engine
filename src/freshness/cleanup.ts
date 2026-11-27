// Expiry: thin wrappers over the cleanup_old_jobs SQL function.

import type { Db } from '../db/connect.js';

export interface SweepOptions {
  /** Omitted values fall back to the SQL function defaults. */
  maxAgeDays?: number | null;
  chatMaxAgeDays?: number | null;
  batchSize: number;
  now: Date;
}

/** One call of cleanup_old_jobs; returns the number of deleted jobs. */
export async function sweepOnce(db: Db, opts: SweepOptions): Promise<number> {
  const params: unknown[] = [opts.batchSize, opts.now.toISOString()];
  const args = ['p_limit => $1', 'p_now => $2'];
  if (opts.maxAgeDays != null) args.push(`p_max_age_days => $${params.push(opts.maxAgeDays)}`);
  if (opts.chatMaxAgeDays != null) {
    args.push(`p_max_chat_age_days => $${params.push(opts.chatMaxAgeDays)}`);
  }
  const { rows } = await db.query<{ deleted: number }>(
    `select public.cleanup_old_jobs(${args.join(', ')}) as deleted`,
    params,
  );
  return rows[0]?.deleted ?? 0;
}

export interface ExpireResult {
  deleted: number;
  iterations: number;
  /** false when the iteration cap was hit while rows were still being deleted */
  drained: boolean;
}

/** Calls the sweep until it deletes nothing or the iteration cap is reached. */
export async function expireJobs(
  db: Db,
  opts: SweepOptions & { maxIterations: number },
): Promise<ExpireResult> {
  let deleted = 0;
  for (let iterations = 1; iterations <= opts.maxIterations; iterations++) {
    const n = await sweepOnce(db, opts);
    deleted += n;
    if (n === 0) return { deleted, iterations, drained: true };
  }
  return { deleted, iterations: opts.maxIterations, drained: false };
}

/**
 * Dry-run estimate. It is approximate: it counts by first_seen_at only, while the real sweep
 * uses coalesce(posted_at, first_seen_at) and picks the cap per source type.
 */
export async function estimateExpired(
  db: Db,
  opts: { maxAgeDays?: number | null; chatMaxAgeDays?: number | null; now: Date },
): Promise<{ other: number; chat: number }> {
  const count = async (days: number): Promise<number> => {
    const cutoff = new Date(opts.now.getTime() - days * 86_400_000).toISOString();
    const { rows } = await db.query<{ n: number }>(
      'select count(*)::int as n from public.jobs where first_seen_at < $1',
      [cutoff],
    );
    return rows[0]?.n ?? 0;
  };
  return {
    other: await count(opts.maxAgeDays ?? 10),
    chat: await count(opts.chatMaxAgeDays ?? 10),
  };
}
