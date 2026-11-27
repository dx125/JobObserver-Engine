// Registers the instances listed in a sources manifest and runs each one, in manifest order.

import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import type { Db } from '../db/connect.js';
import type { ConnectorRunMode, FetchState, RunStats } from '../domain/index.js';
import type { IngestClient } from '../ingest/client.js';
import { ConsoleLogger, type Logger } from './logger.js';
import { buildConnector } from './registry.js';
import { runConnector } from './runner.js';

export interface SourceEntry {
  connector_id: string;
  instance_key: string;
  /** `file` is resolved relative to the manifest's directory. */
  config: Record<string, unknown> & { file: string };
}

export interface InstanceOutcome {
  connector_id: string;
  instance_key: string;
  status: 'success' | 'partial' | 'failure';
  stats?: RunStats;
  error?: string;
}

export async function runSources(opts: {
  db: Db;
  ingest: IngestClient;
  manifestPath: string;
  mode: ConnectorRunMode;
  logger?: (prefix: string) => Logger;
}): Promise<InstanceOutcome[]> {
  const manifestPath = resolve(opts.manifestPath);
  const entries = JSON.parse(await readFile(manifestPath, 'utf8')) as SourceEntry[];
  const makeLogger = opts.logger ?? ((prefix: string) => new ConsoleLogger(prefix));
  const outcomes: InstanceOutcome[] = [];

  for (const entry of entries) {
    const { connector_id, instance_key } = entry;
    const id = `${connector_id}:${instance_key}`;
    try {
      const connector = buildConnector(connector_id);
      const config = { ...entry.config, file: resolve(dirname(manifestPath), entry.config.file) };
      const instance = await register(opts.db, connector_id, instance_key, config, connector);
      if (!instance.enabled) continue;

      const started = await opts.ingest.startRun({ connector_id, instance_key, mode: opts.mode });
      const initialState: FetchState = started.state;
      const result = await runConnector({
        connector,
        context: {
          instance_id: instance.id,
          instance_key,
          config,
          logger: makeLogger(id),
          mode: opts.mode,
        },
        ingest: opts.ingest,
        mode: opts.mode,
        initial_state: initialState,
      });
      await opts.ingest.finishRun({
        run_id: started.run_id,
        status: result.status,
        stats: result.stats,
        next_state: result.next_state,
        ...(result.error ? { error_log: result.error } : {}),
      });
      outcomes.push({
        connector_id,
        instance_key,
        status: result.status,
        stats: result.stats,
        ...(result.error ? { error: result.error } : {}),
      });
    } catch (err) {
      // One failing instance does not stop the others.
      outcomes.push({
        connector_id,
        instance_key,
        status: 'failure',
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
  return outcomes;
}

async function register(
  db: Db,
  connectorId: string,
  instanceKey: string,
  config: Record<string, unknown>,
  connector: ReturnType<typeof buildConnector>,
): Promise<{ id: string; enabled: boolean }> {
  const manifest = connector.manifest();
  await db.query(
    `insert into public.source_connectors
       (connector_id, version, display_name, source_type, manifest_json)
     values ($1, $2, $3, $4, $5)
     on conflict (connector_id) do update
       set version = excluded.version, manifest_json = excluded.manifest_json`,
    [connectorId, manifest.version, manifest.display_name, manifest.source_type, JSON.stringify(manifest)],
  );
  const { rows } = await db.query<{ id: string; enabled: boolean }>(
    `insert into public.source_instances (connector_id, instance_key, config_json)
     values ($1, $2, $3)
     on conflict (connector_id, instance_key) do update set config_json = excluded.config_json
     returning id, enabled`,
    [connectorId, instanceKey, JSON.stringify(config)],
  );
  return rows[0]!;
}
