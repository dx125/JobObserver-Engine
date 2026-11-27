// "Chat posts": free-text messages exported from one channel as a JSON array.

import { INGEST_SCHEMA_VERSION } from '../../domain/index.js';
import type {
  ConnectorManifest,
  FetchBatch,
  FetchState,
  HealthStatus,
  NormalizedJob,
} from '../../domain/index.js';
import type { ConnectorContext, SourceConnector } from '../connector.js';
import { fileHealth, readSourceFile } from '../local-file.js';
import { CHAT_BASE_URL } from './extract.js';
import { parseMessage } from './parse.js';

export interface ChatMessage {
  message_id: number;
  posted_at: string;
  text: string;
}

export class ChatPostConnector implements SourceConnector<ChatMessage> {
  manifest(): ConnectorManifest {
    return {
      connector_id: 'chat_post',
      version: '1.0.0',
      display_name: 'Chat channel posts',
      source_type: 'chat',
      output_schema_version: INGEST_SCHEMA_VERSION,
    };
  }

  healthcheck(ctx: ConnectorContext): Promise<HealthStatus> {
    return fileHealth(ctx);
  }

  async fetch(ctx: ConnectorContext, _state: FetchState): Promise<FetchBatch<ChatMessage>> {
    const channel = channelOf(ctx);
    const messages = JSON.parse(await readSourceFile(ctx)) as ChatMessage[];
    return {
      items: messages.map((m) => ({ source_job_id: `${channel}:${m.message_id}`, raw: m })),
      next_state: { cursor: null, since: new Date().toISOString() },
      more_available: false,
    };
  }

  async normalize(
    ctx: ConnectorContext,
    batch: FetchBatch<ChatMessage>,
  ): Promise<NormalizedJob[]> {
    const channel = channelOf(ctx);
    const jobs: NormalizedJob[] = [];
    for (const { raw } of batch.items) {
      const result = parseMessage({
        text: raw.text,
        channel,
        source_url: `${CHAT_BASE_URL}/${channel}/${raw.message_id}`,
        posted_at: raw.posted_at,
      });
      if (result.kind === 'job') jobs.push(result.job);
    }
    return jobs;
  }
}

function channelOf(ctx: ConnectorContext): string {
  return typeof ctx.config.channel === 'string' ? ctx.config.channel : ctx.instance_key;
}
