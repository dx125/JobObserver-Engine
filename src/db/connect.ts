import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';

export type Db = pg.Client;

/** DATABASE_URL wins; otherwise the URL written by scripts/db-up.sh (run from the repo root). */
export function databaseUrl(): string {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  try {
    return readFileSync(join(process.cwd(), '.pgdata', 'database-url'), 'utf8').trim();
  } catch {
    throw new Error('No database configured: run scripts/db-up.sh or set DATABASE_URL.');
  }
}

export async function connect(url: string = databaseUrl()): Promise<Db> {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  return client;
}
