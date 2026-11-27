import type {
  ConnectorManifest,
  ConnectorRunMode,
  FetchBatch,
  FetchState,
  HealthStatus,
  NormalizedJob,
} from '../domain/index.js';
import type { Logger } from './logger.js';

export interface ConnectorContext {
  /** UUID of the source_instances row. */
  instance_id: string;
  instance_key: string;
  config: Record<string, unknown>;
  logger: Logger;
  /**
   * The run mode the runner was invoked with. A connector may use it as a read-side hint;
   * the runner skips ingest for dry_run regardless of what the connector does.
   */
  mode: ConnectorRunMode;
}

/**
 * Connector contract. Implemented per source format as a plain class.
 * Implementations compose helpers; they do not extend a base class.
 */
export interface SourceConnector<TRaw = unknown> {
  manifest(): ConnectorManifest;
  healthcheck(ctx: ConnectorContext): Promise<HealthStatus>;
  fetch(ctx: ConnectorContext, state: FetchState): Promise<FetchBatch<TRaw>>;
  normalize(ctx: ConnectorContext, batch: FetchBatch<TRaw>): Promise<NormalizedJob[]>;
}
