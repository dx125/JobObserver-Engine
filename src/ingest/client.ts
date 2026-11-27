import type {
  ConnectorRunFinishRequest,
  ConnectorRunStartRequest,
  ConnectorRunStartResponse,
  IngestBatchRequest,
  IngestBatchResponse,
} from '../domain/index.js';

/** What the runner needs from the ingest side. */
export interface IngestClient {
  startRun(req: ConnectorRunStartRequest): Promise<ConnectorRunStartResponse>;
  submitBatch(req: IngestBatchRequest): Promise<IngestBatchResponse>;
  finishRun(req: ConnectorRunFinishRequest): Promise<void>;
}
