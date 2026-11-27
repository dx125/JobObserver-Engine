export type SourceType = 'api' | 'rss' | 'html' | 'partner' | 'chat' | 'aggregator';
export type ConnectorRunMode =
  | 'incremental_sync'
  | 'full_backfill'
  | 'healthcheck'
  | 'dry_run'
  | 'reindex';

export interface ConnectorManifest {
  connector_id: string;
  version: string;
  display_name: string;
  source_type: SourceType;
  output_schema_version: string;
}

export interface FetchState {
  cursor: string | null;
  since: string | null;
}

export interface FetchedItem<TRaw = unknown> {
  source_job_id: string;
  raw: TRaw;
}

export interface FetchBatch<TRaw = unknown> {
  items: FetchedItem<TRaw>[];
  next_state: FetchState;
  more_available: boolean;
}

export interface HealthStatus {
  ok: boolean;
  message?: string;
  checked_at: string;
}

export interface RunStats {
  fetched: number;
  normalized: number;
  submitted: number;
  errors: number;
}
