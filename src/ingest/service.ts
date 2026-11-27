// Accepts one batch of normalized postings: validate, reject stale ones, compute the
// canonical key and hand each posting to the ingest_one_job SQL function.

import type { IngestConfig } from '../config.js';
import type { Db } from '../db/connect.js';
import { computeCanonicalKey } from '../dedup/canonical-key.js';
import type {
  IngestBatchRequest,
  IngestRejectedItem,
  NormalizedJob,
  RemoteScope,
} from '../domain/index.js';
import { truncateHtml } from '../normalization/index.js';

/** Second, larger HTML cap applied on the ingest side (connectors already cap at 50 000). */
const MAX_STORED_HTML_BYTES = 80_000;

export interface IngestResult {
  accepted: number;
  rejected: IngestRejectedItem[];
  duplicates_collapsed: number;
}

export class IngestService {
  constructor(
    private readonly db: Db,
    private readonly config: IngestConfig,
    private readonly clock: () => Date,
  ) {}

  async ingest(body: IngestBatchRequest): Promise<IngestResult> {
    const rawIngestId = await this.recordRawIngest(body);
    const now = this.clock();
    const ageCutoffMs = now.getTime() - this.config.maxJobAgeDays * 86_400_000;
    let accepted = 0;
    let duplicates = 0;
    const rejected: IngestRejectedItem[] = [];

    for (const raw of body.jobs as unknown as Array<Record<string, unknown>>) {
      const validated = validateJob(raw);
      if (!validated.ok) {
        rejected.push({
          source_job_id: typeof raw.source_job_id === 'string' ? raw.source_job_id : '?',
          reason: validated.reason,
        });
        continue;
      }
      const job = validated.value;

      if (job.posted_at) {
        const postedMs = Date.parse(job.posted_at);
        if (Number.isFinite(postedMs) && postedMs < ageCutoffMs) {
          rejected.push({
            source_job_id: job.source_job_id,
            reason: `too_old: posted_at older than ${this.config.maxJobAgeDays} days`,
          });
          continue;
        }
      }

      const canonicalKey = computeCanonicalKey({
        company_name: job.company_name,
        title: job.title,
        remote_scope: job.remote_scope,
        posted_at: job.posted_at,
      });

      try {
        const { rows } = await this.db.query<{ job_id: string; was_duplicate: boolean }>(
          `select * from public.ingest_one_job(
             $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13,
             $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25)`,
          [
            body.connector_id,
            body.instance_key,
            job.source_job_id,
            job.source_url,
            job.canonical_url,
            'api', // source_type is fixed here; see docs/KNOWN_LIMITATIONS.md
            canonicalKey,
            job.title,
            job.company_name,
            job.company_normalized,
            job.location_raw,
            job.location_country_codes,
            job.remote_type,
            job.remote_scope,
            job.employment_type,
            job.seniority,
            job.salary_min,
            job.salary_max,
            job.salary_currency,
            truncateHtml(job.description_html, MAX_STORED_HTML_BYTES),
            job.description_text,
            job.skills,
            job.posted_at,
            rawIngestId,
            now.toISOString(),
          ],
        );
        accepted++;
        if (rows[0]?.was_duplicate) duplicates++;
      } catch (err) {
        rejected.push({
          source_job_id: job.source_job_id,
          reason: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return { accepted, rejected, duplicates_collapsed: duplicates };
  }

  private async recordRawIngest(body: IngestBatchRequest): Promise<string | null> {
    try {
      const { rows } = await this.db.query<{ id: string }>(
        `insert into public.jobs_raw_ingest
           (batch_id, connector_id, instance_key, job_count, schema_version, received_at)
         values ($1, $2, $3, $4, $5, $6)
         on conflict (connector_id, instance_key, batch_id) do update
           set job_count = excluded.job_count, schema_version = excluded.schema_version
         returning id`,
        [
          body.batch_id,
          body.connector_id,
          body.instance_key,
          body.jobs.length,
          body.schema_version,
          this.clock().toISOString(),
        ],
      );
      return rows[0]?.id ?? null;
    } catch (err) {
      console.error('failed to record raw ingest', err);
      return null;
    }
  }
}

interface ValidatedJob {
  source_job_id: string;
  source_url: string;
  canonical_url: string | null;
  title: string;
  company_name: string;
  company_normalized: string;
  location_raw: string | null;
  location_country_codes: string[];
  remote_type: string;
  remote_scope: NormalizedJob['remote_scope'];
  employment_type: string;
  seniority: string;
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string | null;
  description_html: string | null;
  description_text: string;
  skills: string[];
  posted_at: string | null;
}

type Validated = { ok: true; value: ValidatedJob } | { ok: false; reason: string };

const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' ? v : null);
const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];

function validateJob(raw: Record<string, unknown>): Validated {
  const required = ['source_job_id', 'source_url', 'title', 'company_name', 'company_normalized'];
  for (const k of required) {
    const v = raw[k];
    if (typeof v !== 'string' || v.length === 0) {
      return { ok: false, reason: `missing or invalid field: ${k}` };
    }
  }
  return {
    ok: true,
    value: {
      source_job_id: raw.source_job_id as string,
      source_url: raw.source_url as string,
      canonical_url: str(raw.canonical_url),
      title: raw.title as string,
      company_name: raw.company_name as string,
      company_normalized: raw.company_normalized as string,
      location_raw: str(raw.location_raw),
      location_country_codes: strings(raw.location_country_codes),
      remote_type: str(raw.remote_type) ?? 'unknown',
      remote_scope: (str(raw.remote_scope) ?? 'unknown') as RemoteScope,
      employment_type: str(raw.employment_type) ?? 'unknown',
      seniority: str(raw.seniority) ?? 'unknown',
      salary_min: num(raw.salary_min),
      salary_max: num(raw.salary_max),
      salary_currency: str(raw.salary_currency),
      description_html: str(raw.description_html),
      description_text: str(raw.description_text) ?? '',
      skills: strings(raw.skills),
      posted_at: str(raw.posted_at),
    },
  };
}
