// "RSS feed": an aggregator of remote jobs, items titled "Company: Role".

import { createHash } from 'node:crypto';
import { XMLParser } from 'fast-xml-parser';
import { INGEST_SCHEMA_VERSION } from '../domain/index.js';
import type {
  ConnectorManifest,
  FetchBatch,
  FetchState,
  HealthStatus,
  NormalizedJob,
} from '../domain/index.js';
import {
  cleanTitle,
  extractSalary,
  extractSeniority,
  htmlToText,
  inferRemoteScope,
  mapEmploymentType,
  normalizeCompanyName,
  parseCountryCodes,
  truncateHtml,
} from '../normalization/index.js';
import type { ConnectorContext, SourceConnector } from './connector.js';
import { fileHealth, readSourceFile } from './local-file.js';

export interface FeedItem {
  title: string;
  link: string;
  description: string;
  pubDate: string;
  guid: string | { '#text': string };
  region?: string;
  category?: string;
}

export class RssFeedConnector implements SourceConnector<FeedItem> {
  private readonly parser = new XMLParser({
    ignoreAttributes: false,
    // Large feeds can exceed the default entity-expansion cap.
    processEntities: { enabled: true, maxTotalExpansions: 100_000 },
  });

  manifest(): ConnectorManifest {
    return {
      connector_id: 'rss_feed',
      version: '1.0.0',
      display_name: 'RSS job feed',
      source_type: 'rss',
      output_schema_version: INGEST_SCHEMA_VERSION,
    };
  }

  healthcheck(ctx: ConnectorContext): Promise<HealthStatus> {
    return fileHealth(ctx);
  }

  async fetch(ctx: ConnectorContext, _state: FetchState): Promise<FetchBatch<FeedItem>> {
    const parsed = this.parser.parse(await readSourceFile(ctx)) as {
      rss?: { channel?: { item?: FeedItem | FeedItem[] } };
    };
    const items = parsed.rss?.channel?.item;
    const list = Array.isArray(items) ? items : items ? [items] : [];
    return {
      items: list.map((item) => ({ source_job_id: extractGuid(item), raw: item })),
      next_state: { cursor: null, since: new Date().toISOString() },
      more_available: false,
    };
  }

  async normalize(
    _ctx: ConnectorContext,
    batch: FetchBatch<FeedItem>,
  ): Promise<NormalizedJob[]> {
    return batch.items.map(({ raw, source_job_id }) => this.normalizeOne(raw, source_job_id));
  }

  private normalizeOne(raw: FeedItem, sourceJobId: string): NormalizedJob {
    const html = raw.description ?? '';
    const text = htmlToText(html);
    const { company, title } = splitTitle(raw.title);
    const locationRaw = raw.region ?? null;
    const salary = extractSalary(text);

    return {
      source_job_id: sourceJobId,
      source_url: raw.link,
      canonical_url: raw.link,
      title: cleanTitle(title),
      company_name: company,
      company_normalized: normalizeCompanyName(company),
      location_raw: locationRaw,
      location_country_codes: locationRaw ? parseCountryCodes(locationRaw) : [],
      remote_type: 'remote',
      remote_scope: inferRemoteScope(locationRaw),
      employment_type: mapEmploymentType(raw.category ?? null),
      seniority: extractSeniority(title),
      salary_min: salary.min,
      salary_max: salary.max,
      salary_currency: salary.currency,
      description_html: truncateHtml(html),
      description_text: text,
      skills: [],
      posted_at: parseRfc822(raw.pubDate),
      metadata: { category: raw.category },
    };
  }
}

function extractGuid(item: FeedItem): string {
  const guid = typeof item.guid === 'string' ? item.guid : (item.guid?.['#text'] ?? item.link);
  return createHash('sha1').update(guid).digest('hex').slice(0, 24);
}

function splitTitle(title: string): { company: string; title: string } {
  const parts = title.split(':');
  if (parts.length >= 2) {
    return { company: parts[0]!.trim(), title: parts.slice(1).join(':').trim() };
  }
  return { company: 'Unknown', title: title.trim() };
}

function parseRfc822(s: string): string | null {
  if (!s) return null;
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d.toISOString();
}
