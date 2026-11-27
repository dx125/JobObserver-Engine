// Runtime limits, read from environment variables with documented defaults.

const MIN_AGE_DAYS = 1;
const MAX_AGE_DAYS = 3650; // sanity cap on the env value

export interface IngestConfig {
  /**
   * Postings whose posted_at is older than this are rejected at ingest and removed by the
   * sweep at the end of every run. Env: MAX_JOB_AGE_DAYS. Default: 10.
   */
  maxJobAgeDays: number;
  /**
   * Cap used by the sweep for jobs whose only sources have source_type 'chat'.
   * Env: MAX_CHAT_JOB_AGE_DAYS. Default: 10.
   */
  maxChatJobAgeDays: number;
  /** Maximum rows one sweep call deletes. Env: CLEANUP_BATCH_SIZE. Default: 5000. */
  cleanupBatchSize: number;
}

function readPositiveInt(
  env: NodeJS.ProcessEnv,
  name: string,
  fallback: number,
  min = MIN_AGE_DAYS,
  max = MAX_AGE_DAYS,
): number {
  const raw = env[name];
  if (!raw) return fallback;
  const n = parseInt(raw, 10);
  if (Number.isFinite(n) && n >= min && n <= max) return n;
  return fallback;
}

export function getIngestConfig(env: NodeJS.ProcessEnv = process.env): IngestConfig {
  return {
    maxJobAgeDays: readPositiveInt(env, 'MAX_JOB_AGE_DAYS', 10),
    maxChatJobAgeDays: readPositiveInt(env, 'MAX_CHAT_JOB_AGE_DAYS', 10),
    cleanupBatchSize: readPositiveInt(env, 'CLEANUP_BATCH_SIZE', 5000, 1, 50_000),
  };
}
