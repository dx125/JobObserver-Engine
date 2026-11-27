import { AtsJsonConnector } from './ats-json.js';
import { ChatPostConnector } from './chat-post/connector.js';
import type { SourceConnector } from './connector.js';
import { RssFeedConnector } from './rss-feed.js';

export function buildConnector(connectorId: string): SourceConnector {
  switch (connectorId) {
    case 'ats_json':
      return new AtsJsonConnector();
    case 'rss_feed':
      return new RssFeedConnector();
    case 'chat_post':
      return new ChatPostConnector();
    default:
      throw new Error(`Unknown connector_id: ${connectorId}`);
  }
}
