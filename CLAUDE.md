# CLAUDE.md

Guidance for AI assistants working in this repository. Read `docs/ARCHITECTURE.md` first;
current behavior limits are listed in `docs/KNOWN_LIMITATIONS.md`.

## Sessions

- There is no network access. Do not add code that calls any remote service.
- Use invented data only: no real job postings, companies, people, contacts or boards. Domains are
  `example.com` and `example.org`.
- No machine learning and no embeddings. Deduplication is algorithmic.
- Everything is in English: code, comments, documentation and commit messages.
- Start the database with `bash scripts/db-up.sh` (as a non-root user); stop it with
  `bash scripts/db-down.sh`.
- Verify with `npm test`. Changes that touch SQL, ingest or expiry also need `npm run smoke` with
  the database running.

## Commands

```bash
npm ci
npm run build
npm test
bash scripts/db-up.sh
npm run smoke
```

## Notes

- Migrations in `db/migrations/` are applied once each, in file name order. Add a new file instead of
  editing an applied one, or run `bash scripts/db-reset.sh`.
- Pass `--now` to `ingest` and `expire` for repeatable results.
- `npm run smoke` empties the engine tables of the local database.
