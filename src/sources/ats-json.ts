// "ATS JSON": one company's job board exported as a JSON document.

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
  inferRemoteType,
  mapEmploymentType,
  normalizeCompanyName,
  parseCountryCodes,
  truncateHtml,
} from '../normalization/index.js';
import type { ConnectorContext, SourceConnector } from './connector.js';
import { fileHealth, readSourceFile, requireString } from './local-file.js';

export interface AtsPosting {
  id: number;
  title: string;
  updated_at: string;
  url: string;
  location: { name: string } | null;
  /** HTML with entity-escaped markup */
  body_html: string;
  metadata?: Array<{ name: string; value: unknown }> | null;
}

export class AtsJsonConnector implements SourceConnector<AtsPosting> {
  manifest(): ConnectorManifest {
    return {
      connector_id: 'ats_json',
      version: '1.0.0',
      display_name: 'ATS JSON board',
      source_type: 'api',
      output_schema_version: INGEST_SCHEMA_VERSION,
    };
  }

  healthcheck(ctx: ConnectorContext): Promise<HealthStatus> {
    return fileHealth(ctx);
  }

  async fetch(ctx: ConnectorContext, _state: FetchState): Promise<FetchBatch<AtsPosting>> {
    const body = JSON.parse(await readSourceFile(ctx)) as { postings: AtsPosting[] };
    return {
      items: body.postings.map((p) => ({ source_job_id: String(p.id), raw: p })),
      next_state: { cursor: null, since: new Date().toISOString() },
      more_available: false,
    };
  }

  async normalize(
    ctx: ConnectorContext,
    batch: FetchBatch<AtsPosting>,
  ): Promise<NormalizedJob[]> {
    const company =
      typeof ctx.config.company_name === 'string'
        ? ctx.config.company_name
        : requireString(ctx, 'board_id');
    return batch.items.map(({ raw }) => this.normalizeOne(raw, company));
  }

  private normalizeOne(raw: AtsPosting, company: string): NormalizedJob {
    const html = decodeHtmlEntities(raw.body_html ?? '');
    const text = htmlToText(html);
    const locationRaw = raw.location?.name ?? null;
    const employmentMeta = (raw.metadata ?? []).find((m) => /employment/i.test(m.name));
    const salary = extractSalary(text);

    return {
      source_job_id: String(raw.id),
      source_url: raw.url,
      canonical_url: raw.url,
      title: cleanTitle(raw.title),
      company_name: company,
      company_normalized: normalizeCompanyName(company),
      location_raw: locationRaw,
      location_country_codes: locationRaw ? parseCountryCodes(locationRaw) : [],
      remote_type: inferRemoteType(locationRaw, raw.title),
      remote_scope: inferRemoteScope(locationRaw),
      employment_type: mapEmploymentType(
        typeof employmentMeta?.value === 'string' ? employmentMeta.value : null,
      ),
      seniority: extractSeniority(raw.title),
      salary_min: salary.min,
      salary_max: salary.max,
      salary_currency: salary.currency,
      description_html: truncateHtml(html),
      description_text: text,
      skills: [],
      posted_at: raw.updated_at,
      metadata: {},
    };
  }
}

function decodeHtmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}
