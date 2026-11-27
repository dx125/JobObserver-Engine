// End to end against PostgreSQL: load the fixtures, check that obvious duplicates merged,
// load again, then expire. Run with `npm run smoke` after scripts/db-up.sh.
//
// The test empties every engine table first, so it refuses non-local databases.

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { connect, databaseUrl, type Db } from '../../src/db/connect.js';
import { expireJobs } from '../../src/freshness/cleanup.js';
import { DbIngestClient } from '../../src/ingest/db-client.js';
import { getIngestConfig } from '../../src/config.js';
import { runSources } from '../../src/sources/run-sources.js';

const INGEST_NOW = new Date('2026-01-15T12:00:00Z');
const EXPIRE_NOW = new Date('2026-01-22T00:00:00Z');
const silent = { info() {}, warn() {}, error() {} };

let db: Db;

before(async () => {
  const url = databaseUrl();
  const host = new URL(url).hostname;
  assert.ok(['127.0.0.1', 'localhost'].includes(host), `refusing to truncate tables on ${host}`);
  db = await connect(url);
  await db.query(
    `truncate public.job_skills, public.job_sources, public.jobs, public.jobs_raw_ingest,
              public.connector_runs, public.source_instances, public.source_connectors cascade`,
  );
});

after(async () => {
  await db?.end();
});

const load = () =>
  runSources({
    db,
    // Explicit config so that environment variables cannot change the expected numbers.
    ingest: new DbIngestClient(db, { clock: () => INGEST_NOW, config: getIngestConfig({}) }),
    manifestPath: 'fixtures/smoke/sources.json',
    mode: 'incremental_sync',
    logger: () => silent,
  });

const count = async (table: 'jobs' | 'job_sources'): Promise<number> =>
  (await db.query<{ n: number }>(`select count(*)::int as n from public.${table}`)).rows[0]!.n;

const sourcesOf = async (title: string): Promise<string[]> =>
  (
    await db.query<{ connector_id: string }>(
      `select s.connector_id from public.job_sources s join public.jobs j on j.id = s.job_id
        where j.title = $1 order by s.connector_id`,
      [title],
    )
  ).rows.map((r) => r.connector_id);

test('load, merge duplicates, reload, expire', async () => {
  const outcomes = await load();
  assert.deepEqual(
    outcomes.map((o) => [o.connector_id, o.status, o.stats?.submitted]),
    [
      ['ats_json', 'partial', 4], // one posting is rejected as too old
      ['rss_feed', 'success', 5],
      ['chat_post', 'success', 2], // the CV and the promo post are skipped
    ],
  );

  // 11 accepted postings collapse into 8 jobs.
  assert.equal(await count('job_sources'), 11);
  assert.equal(await count('jobs'), 8);
  assert.deepEqual(await sourcesOf('Backend Engineer'), ['ats_json', 'rss_feed']);
  assert.deepEqual(await sourcesOf('Data Engineer'), ['ats_json', 'rss_feed']);
  assert.deepEqual(await sourcesOf('Site Reliability Engineer'), ['chat_post', 'rss_feed']);

  // Loading the same files again adds nothing.
  await load();
  assert.equal(await count('job_sources'), 11);
  assert.equal(await count('jobs'), 8);

  const result = await expireJobs(db, {
    now: EXPIRE_NOW,
    batchSize: 5000,
    maxIterations: 50,
  });
  assert.equal(result.deleted, 2);
  assert.equal(result.drained, true);
  assert.equal(await count('jobs'), 6);
  assert.equal(await count('job_sources'), 9);
  assert.deepEqual(await sourcesOf('QA Engineer'), []);
  assert.deepEqual(await sourcesOf('Mobile Developer'), []);
});
