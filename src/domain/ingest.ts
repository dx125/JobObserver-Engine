import type { NormalizedJob } from './job.js';

export interface IngestBatchRequest {
  connector_id: string;
  instance_key: string;
  schema_version: string;
  batch_id: string;
  jobs: NormalizedJob[];
}

export interface IngestRejectedItem {
  source_job_id: string;
  reason: string;
}

export interface IngestBatchResponse {
  accepted: number;
  rejected: IngestRejectedItem[];
  duplicates_collapsed: number;
  batch_id: string;
}

export interface ConnectorRunStartRequest {
  connector_id: string;
  instance_key: string;
  mode: string;
}

export interface ConnectorRunStartResponse {
  run_id: string;
  state: { cursor: string | null; since: string | null };
}

export interface ConnectorRunFinishRequest {
  run_id: string;
  status: 'success' | 'failure' | 'partial';
  stats: {
    fetched: number;
    normalized: number;
    submitted: number;
    errors: number;
  };
  next_state: { cursor: string | null; since: string | null };
  error_log?: string;
}
