# Known limitations

Facts about the current code.

## Matching

- Apart from a source posting being seen again, postings merge only on exact equality of the
  canonical key.
- Punctuation is stripped from titles, so `C# Developer`, `C++ Developer` and `C Developer` produce
  the same title part.
- Company normalization keeps only `a-z`, digits and spaces. Accented letters are dropped
  (`Société` becomes `socit`).
- A company name written entirely in a non-Latin script normalizes to an empty string, and ingest
  rejects the posting (`missing or invalid field: company_normalized`).
- Names that mix scripts keep only the Latin part, so different companies that share it can merge.
- Dotted legal suffixes are not removed: `Acme L.L.C.` normalizes to `acme l l c`.
- Abbreviations are not expanded: `Sr. Developer` and `Senior Developer` differ.
- Location, country codes, `remote_type`, salary, description and URL are not part of the key. Two
  openings with the same company, title, scope and day merge even if they are in different countries.
- The day is the first 10 characters of `posted_at` as written, with no time zone conversion. The
  same posting seen with dates one day apart produces two jobs.
- A repost on a later day under a new source id becomes a new job.
- `rss_feed` items without `Company:` in the title get the company `Unknown` and can merge with each
  other.

## Merging

- The content of a merged job depends on load order: the first posting's fields stay.
- Any source of a merged job that is seen again overwrites the whole job row with its own fields.
- After such an overwrite the stored `canonical_key` may no longer correspond to the stored fields.
- Skills are not updated when a known source posting is seen again.
- Merged jobs are never split.
- Each posting is ingested on its own: a batch is not one transaction. Matching is a read followed
  by an insert, so concurrent loads of the same key can fail on the unique constraint, and the losing
  posting is rejected.

## Freshness

- Deletion uses `posted_at`, or `first_seen_at` when it is missing. A posting that is still present
  in its source is deleted once old enough.
- A posting without `posted_at` that was deleted gets a new `first_seen_at` when loaded again.
- `ats_json` uses `updated_at` as `posted_at`, so an edit makes a posting look newer.
- Ingest always writes `source_type = 'api'` to `job_sources`, whatever the connector declares.
  Therefore the chat-only age cap is never applied.
- `npm run expire` does not read `MAX_JOB_AGE_DAYS`; without flags it uses the SQL default of 10.
- The sweep at the end of a source run is a single call, limited to `CLEANUP_BATCH_SIZE` rows.
- `npm run expire -- --dry-run` is an estimate based on `first_seen_at` only. It can differ from what
  the real run deletes.
- Deletion is permanent; no history of removed jobs is kept.

## Fields

- `status` is always `active` and `quality_score` is always 0.5; nothing updates them.
- Salary: a number written without thousands separators or a suffix, such as `$90000`, is not
  recognized. `$90k - $120k` (currency sign on both ends) yields 90000 for both bounds. Only the
  first number in the text is considered when there is no range.
- Location matching is by substring for regions: the `eu` token matches inside words such as
  `Reutlingen`. Any two-letter upper-case word that is a known country code counts, as in `IT Park`.
- `Associate Director` is classified as `junior`.
- HTML to text decodes only a few entities.

## Sources

- Each source file is read in full as one batch.
- `chat_post` rules are English only.
- The cursor is stored but no source uses it.
- `isLikelyItJob` is not applied by any source.

## Tests

- Automated tests cover company normalization, the IT filter and one end-to-end scenario. There are
  no separate tests for the canonical key, the merge rules or the other parsers.
