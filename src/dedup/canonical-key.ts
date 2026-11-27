import { createHash } from 'node:crypto';
import { normalizeCompanyName } from '../normalization/index.js';
import type { NormalizedJob } from '../domain/index.js';

export interface CanonicalKeyInput {
  company_name: string;
  title: string;
  remote_scope: NormalizedJob['remote_scope'];
  posted_at: string | null;
}

/**
 * Stage-2 deterministic dedup key (stage 1 is the exact source match, see
 * db/migrations/002_ingest_function.sql).
 * Components: normalized company | normalized title | remote_scope | posted_at_day.
 */
export function computeCanonicalKey(input: CanonicalKeyInput): string {
  const company = normalizeCompanyName(input.company_name);
  const title = normalizeTitle(input.title);
  const scope = input.remote_scope ?? 'unknown';
  const day = input.posted_at ? input.posted_at.slice(0, 10) : '';
  const payload = `${company}|${title}|${scope}|${day}`;
  return createHash('sha1').update(payload).digest('hex');
}

function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
