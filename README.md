# jobobserver-engine

A job posting ingestion engine in TypeScript on PostgreSQL. It reads postings from local files in
three source formats, normalizes their fields, merges postings that share a deterministic canonical
key, records which sources each job came from, and deletes jobs past an age limit. All data in this
repository is invented.

## Requirements

- Node.js 22 or newer
- PostgreSQL 13 or newer (server binaries; no extensions needed). The scripts find them with
  `pg_config --bindir`, then on `PATH`, then under `/usr/lib/postgresql/*/bin`.
- bash. The database scripts must run as a non-root user.

## Commands

```bash
npm ci                 # install dependencies
npm run build          # compile to dist/
npm test               # unit tests (no database needed)

bash scripts/db-up.sh  # private cluster in ./.pgdata, migrations applied
npm run smoke          # end-to-end test against that database (empties its tables first)
bash scripts/db-down.sh
bash scripts/db-reset.sh   # delete the cluster and create it again
```

`db-up.sh` picks a free port starting at 54329 (override the start with `PGENGINE_PORT`), listens on
127.0.0.1 only with trust authentication, and writes the connection URL to `.pgdata/database-url`.
Set `DATABASE_URL` to use another database.

Load sources and expire old jobs:

```bash
npm run ingest -- --sources fixtures/smoke/sources.json --now=2026-01-15T12:00:00Z
npm run expire -- --now=2026-01-22T00:00:00Z --dry-run
npm run expire -- --now=2026-01-22T00:00:00Z
```

`--now` fixes the clock; the fixtures are dated January 2026, so without it they are rejected as too
old. Nothing runs on a timer.

| Variable | Default | Used by |
| --- | --- | --- |
| `MAX_JOB_AGE_DAYS` | 10 | age check at ingest, sweep after each source run |
| `MAX_CHAT_JOB_AGE_DAYS` | 10 | sweep after each source run |
| `CLEANUP_BATCH_SIZE` | 5000 | sweep after each source run |

## Layout

```
db/migrations/      schema, ingest function, cleanup function
scripts/            db-up.sh, db-down.sh, db-reset.sh
src/domain/         shared types
src/normalization/  company, title, location, salary, seniority, employment type, HTML, IT filter
src/dedup/          canonical key
src/sources/        connector interface, runner, three source formats
src/ingest/         batch ingest and run bookkeeping
src/freshness/      expiry
src/cli/            ingest and expire commands
fixtures/smoke/     invented postings used by the smoke test
test/               unit/ and smoke/
docs/               ARCHITECTURE.md, KNOWN_LIMITATIONS.md
```

## What was left out of the original system

This code was extracted from a larger private system. Not included:

- **AI features:** model calls, embeddings, vector search and LLM-parsed job fields.
- **Network access:** connectors that downloaded postings, HTTP clients, schedules, retries and
  timeouts. Sources now read local files.
- **Supabase:** Edge Functions, authentication, row-level security, database roles and project
  configuration. Ingest runs as ordinary Node code against PostgreSQL.
- Also not included: text search, saved searches, the per-source visibility flag, the desktop
  client and CI workflows.

## License

MIT, see [LICENSE](LICENSE).
