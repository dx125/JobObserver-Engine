# Architecture

The pipeline as it is now.

## Stages

```
sources manifest -> connector.fetch (local file) -> connector.normalize
   -> runner -> IngestService (validate, age check, canonical key)
   -> SQL ingest_one_job (merge or insert, provenance)
   -> end of run: SQL cleanup_old_jobs
```

1. **Registration** (`src/sources/run-sources.ts`). Each manifest entry upserts a row in
   `source_connectors` and `source_instances`. Disabled instances are skipped. Instances run one
   after another in manifest order.
2. **Fetch** reads the instance's file and returns raw items with a `source_job_id`.
3. **Normalize** turns raw items into `NormalizedJob` records (`src/domain/job.ts`).
4. **Runner** (`src/sources/runner.ts`) submits each batch unless the mode is `dry_run`. In
   `healthcheck` mode it only checks that the file is readable.
5. **Ingest** (`src/ingest/service.ts`) records the batch in `jobs_raw_ingest`, rejects postings with
   missing required fields (`source_job_id`, `source_url`, `title`, `company_name`,
   `company_normalized`), rejects postings whose `posted_at` is older than `MAX_JOB_AGE_DAYS`,
   computes the canonical key and calls `ingest_one_job` once per posting.
6. **Run end** (`src/ingest/db-client.ts`) stores run statistics and the cursor, then runs one
   cleanup sweep.

## Source formats

| Connector | Input | Company | `posted_at` | `source_job_id` |
| --- | --- | --- | --- | --- |
| `ats_json` | JSON `{ postings: [...] }` | `config.company_name`, else `config.board_id` | `updated_at` | posting `id` |
| `rss_feed` | RSS 2.0; item title `Company: Role` | text before the first `:`, else `Unknown` | `pubDate` | first 24 hex characters of SHA-1 of `guid` or `link` |
| `chat_post` | JSON array of `{ message_id, posted_at, text }` | taken from the text, else the channel name | `posted_at` | `channel:message_id` |

`chat_post` first classifies each message (job, CV, other) with keyword rules and extracts fields
only from job posts. Posts with extraction confidence below 0.2 are skipped. `rss_feed` always sets
`remote_type` to `remote`.

## Normalization (`src/normalization/`)

- **Company:** lower case; `.` and `,` become spaces; trailing legal suffixes are removed; then every
  character outside `a-z`, `0-9` and space is dropped.
- **Title:** whitespace collapsed and surrounding separators trimmed. The key applies its own title
  normalization (below).
- **Location:** `remote_type`, `remote_scope` (`worldwide`, `region`, `country`, `unknown`) and
  country codes from keyword lists.
- **Salary:** first number range or single number in the text, with an optional `k`/`m` suffix;
  values outside 1000 to 10 000 000 are ignored.
- **Seniority, employment type:** ordered regular expressions.
- **HTML:** converted to text; stored HTML is capped at 50 000 bytes by connectors and 80 000 bytes
  at ingest.
- **IT filter** (`isLikelyItJob`): keyword allow and deny lists. No current source calls it.

## Canonical key (`src/dedup/canonical-key.ts`)

SHA-1 of `company|title|remote_scope|day`:

- `company`: the company normalization above, applied to `company_name`;
- `title`: lower case, every character that is not a letter or digit becomes a space, collapsed;
- `remote_scope`: as normalized;
- `day`: the first 10 characters of `posted_at`, or empty.

Matching is exact equality of this key. There is no similarity scoring and there are no thresholds.

## Schema

| Table | Key fields |
| --- | --- |
| `jobs` | `id`, `canonical_key` (unique), `title`, `company_name`, `company_normalized`, location and type fields, salary fields, `description_html`, `description_text`, `posted_at`, `first_seen_at`, `last_seen_at`, `status`, `quality_score`, `canonical_url` |
| `job_sources` | `job_id` (cascade delete), unique `(connector_id, instance_key, source_job_id)`, `source_url`, `source_type`, `source_posted_at`, `last_seen_at`, `raw_ingest_id` |
| `job_skills` | `(job_id, skill)`, cascade delete |
| `jobs_raw_ingest` | batch metadata: `batch_id`, `connector_id`, `instance_key`, `job_count`, `schema_version` |
| `source_connectors` | one row per source format, with its manifest |
| `source_instances` | unique `(connector_id, instance_key)`, `enabled`, `config_json`, `cursor_json`, `last_run_at`, `last_success_at` |
| `connector_runs` | `mode`, `started_at`, `finished_at`, `status`, `stats_json`, `error_log` |
| `schema_migrations` | maintained by `scripts/db-up.sh` |

## Merge rules (`db/migrations/002_ingest_function.sql`)

1. **Same source posting** (`connector_id`, `instance_key`, `source_job_id` already known): the job
   row is overwritten with this posting's title, company, location, type, salary and description
   fields. `posted_at` and `canonical_url` take the new value when present. `canonical_key` is not
   recomputed and skills are not updated. The source row is updated.
2. **Same canonical key:** only `last_seen_at` and an empty `canonical_url` change on the job; the
   other fields keep the values of the first posting loaded. A source row is added and skills are
   unioned.
3. **Otherwise** a new job is inserted with its source row and skills.

`was_duplicate` is true for cases 1 and 2.

## Freshness and deletion

- At ingest, a posting with `posted_at` older than `MAX_JOB_AGE_DAYS` (default 10) is rejected.
- `cleanup_old_jobs` hard-deletes jobs whose `coalesce(posted_at, first_seen_at)` is older than the
  cap, at most `p_limit` per call. Source and skill rows cascade.
- The cap is `p_max_age_days` for a job with any source whose `source_type` is not `chat`, otherwise
  `p_max_chat_age_days`.
- `last_seen_at` is recorded but not used for deletion.

## Entry points

| Entry point | What it does |
| --- | --- |
| `npm run ingest -- --sources <manifest> [--now] [--mode]` | run every instance in the manifest |
| `npm run expire -- [--now] [--max-age-days] [--chat-max-age-days] [--batch-size] [--max-iterations] [--dry-run]` | sweep until nothing is deleted or the iteration cap is hit (exit code 2) |
| `runSources`, `DbIngestClient`, `expireJobs` | the same operations from code |
