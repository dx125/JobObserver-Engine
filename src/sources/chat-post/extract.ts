// Field extraction for posts classified as jobs. Reuses the normalization helpers and adds
// post-specific rules (apply-link choice, hashtag tags, first-line title fallback).
// Missing fields get defaults instead of throwing.

import type { NormalizedJob } from '../../domain/index.js';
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
} from '../../normalization/index.js';
import type { NormalizedText } from './normalize-text.js';

/** Base address of the invented chat service that posts come from. */
export const CHAT_BASE_URL = 'https://chat.example.com';

export interface ExtractedJob {
  job: NormalizedJob;
  confidence: number;
}

export interface ExtractContext {
  channel: string;
  source_url: string;
  posted_at: string;
}

/** Technology tags. Hashtags (without `#`) and inline words both map through this. */
const TECH_DICT: Record<string, string> = {
  js: 'javascript', javascript: 'javascript',
  ts: 'typescript', typescript: 'typescript',
  node: 'node', nodejs: 'node', 'node.js': 'node',
  react: 'react', reactjs: 'react',
  vue: 'vue', vuejs: 'vue',
  angular: 'angular',
  python: 'python', py: 'python',
  django: 'django', flask: 'flask', fastapi: 'fastapi',
  java: 'java', kotlin: 'kotlin', scala: 'scala',
  go: 'go', golang: 'go',
  rust: 'rust',
  cpp: 'cpp', 'c++': 'cpp', csharp: 'csharp', 'c#': 'csharp',
  ruby: 'ruby', rails: 'rails',
  php: 'php', laravel: 'laravel',
  swift: 'swift', objc: 'objectivec',
  flutter: 'flutter', dart: 'dart',
  aws: 'aws', gcp: 'gcp', azure: 'azure',
  k8s: 'kubernetes', kubernetes: 'kubernetes',
  docker: 'docker', terraform: 'terraform',
  postgres: 'postgres', postgresql: 'postgres', mysql: 'mysql',
  mongodb: 'mongodb', redis: 'redis', kafka: 'kafka',
  devops: 'devops', sre: 'sre',
  qa: 'qa', testing: 'qa',
  frontend: 'frontend', backend: 'backend', fullstack: 'fullstack',
};

export function extractJob(normalized: NormalizedText, ctx: ExtractContext): ExtractedJob | null {
  if (!normalized.text) return null;
  const text = normalized.text;

  const title = extractTitle(text);
  const company = extractCompany(text);
  const locationRaw = extractLocationRaw(text);
  const remoteType = inferRemoteType(locationRaw, text);
  const remoteScope = inferRemoteScope(locationRaw);
  const countryCodes = locationRaw ? parseCountryCodes(locationRaw) : [];
  const employment = mapEmploymentType(text);
  const seniority = extractSeniority(title || text);
  const salary = extractSalary(text);
  const skills = extractSkills(normalized);
  const applyUrl = pickApplyUrl(normalized.urls, normalized.mentions, normalized.emails);

  // Confidence reflects how much of the structured shape was recovered.
  const confidence = scoreExtraction({
    hasTitle: Boolean(title),
    hasCompany: Boolean(company),
    hasLocation: Boolean(locationRaw),
    hasSalary: salary.min !== null,
    hasApply: Boolean(applyUrl),
    hasSkills: skills.length > 0,
    knownRemoteType: remoteType !== 'unknown',
  });

  const html = `<p>${escapeHtml(text)}</p>`;

  const job: NormalizedJob = {
    source_job_id: sourceJobIdFromUrl(ctx.source_url),
    source_url: ctx.source_url,
    canonical_url: applyUrl ?? ctx.source_url,
    title: cleanTitle(title || firstNonEmptyLine(text) || 'Untitled role'),
    // Without a company in the text, the channel name namespaces the posting.
    company_name: company || ctx.channel,
    company_normalized: normalizeCompanyName(company || ctx.channel),
    location_raw: locationRaw,
    location_country_codes: countryCodes,
    remote_type: remoteType,
    remote_scope: remoteScope,
    employment_type: employment,
    seniority,
    salary_min: salary.min,
    salary_max: salary.max,
    salary_currency: salary.currency,
    description_html: truncateHtml(html),
    description_text: htmlToText(html),
    skills,
    posted_at: ctx.posted_at,
    metadata: {
      channel: ctx.channel,
      hashtags: normalized.hashtags,
      mentions: normalized.mentions,
      emails_count: normalized.emails.length,
    },
  };

  return { job, confidence };
}

function extractTitle(text: string): string | null {
  // Heuristic 1: "Role: ..." / "Position: ..." labels
  const labelMatch = text.match(/^\s*(?:role|position|title|vacancy)\s*[:\-—]\s*(.+)$/im);
  if (labelMatch) return labelMatch[1]!.trim().slice(0, 200);

  // Heuristic 2: first non-empty line if it looks like a role title
  const first = firstNonEmptyLine(text);
  if (first && first.length <= 120 && !/https?:\/\//.test(first)) {
    if (/\b(developer|engineer|designer|manager|analyst|architect|scientist|qa|tester|devops|sre)\b/i.test(first)) {
      return first;
    }
  }
  return null;
}

function extractCompany(text: string): string | null {
  // "at Acme", "Acme is hiring", "Company: Acme"
  const m1 = text.match(/\b(?:at|@)\s+([A-Z][\w&.\- ]{1,40}?)(?:\s+is hiring|\s*[\n,.])/);
  if (m1) return m1[1]!.trim();
  const m2 = text.match(/\b([A-Z][\w&.\- ]{2,40}?)\s+is\s+hiring\b/);
  if (m2) return m2[1]!.trim();
  const m3 = text.match(/^\s*company\s*[:\-—]\s*(.+)$/im);
  if (m3) return m3[1]!.trim().slice(0, 80);
  return null;
}

function extractLocationRaw(text: string): string | null {
  // Labels first
  const m = text.match(/^\s*(?:location|locations?|where)\s*[:\-—]\s*(.+)$/im);
  if (m) return m[1]!.trim().slice(0, 200);
  // Inline phrases
  if (/\bremote\s+(worldwide|globally|anywhere|worldwide remote)\b/i.test(text)) return 'Remote worldwide';
  if (/\bremote\s+(eu|europe|emea)\b/i.test(text)) return 'Remote EU';
  if (/\bremote\s+(us|usa|north america)\b/i.test(text)) return 'Remote US';
  if (/\bremote\s+(latam|latin america)\b/i.test(text)) return 'Remote LATAM';
  if (/\bremote\s+only\b/i.test(text)) return 'Remote';
  return null;
}

function extractSkills(n: NormalizedText): string[] {
  const found = new Set<string>();
  for (const tag of n.hashtags) {
    const canonical = TECH_DICT[tag.toLowerCase()];
    if (canonical) found.add(canonical);
  }
  for (const [token, canonical] of Object.entries(TECH_DICT)) {
    if (token.length < 2) continue;
    const re = new RegExp(`\\b${escapeRegExp(token)}\\b`, 'i');
    if (re.test(n.text)) found.add(canonical);
  }
  return Array.from(found).sort();
}

function pickApplyUrl(urls: string[], mentions: string[], emails: string[]): string | null {
  // Prefer obvious apply links
  const preferred = urls.find((u) => /(jobs\.|careers?\.)/i.test(u));
  if (preferred) return preferred;
  if (urls.length > 0) return urls[0]!;
  if (mentions.length > 0) return `${CHAT_BASE_URL}/${mentions[0]}`;
  if (emails.length > 0) return `mailto:${emails[0]}`;
  return null;
}

function scoreExtraction(s: {
  hasTitle: boolean;
  hasCompany: boolean;
  hasLocation: boolean;
  hasSalary: boolean;
  hasApply: boolean;
  hasSkills: boolean;
  knownRemoteType: boolean;
}): number {
  let score = 0;
  if (s.hasTitle) score += 0.25;
  if (s.hasCompany) score += 0.15;
  if (s.hasLocation) score += 0.1;
  if (s.hasSalary) score += 0.15;
  if (s.hasApply) score += 0.2;
  if (s.hasSkills) score += 0.1;
  if (s.knownRemoteType) score += 0.05;
  return Math.min(1, score);
}

function firstNonEmptyLine(text: string): string {
  for (const line of text.split('\n')) {
    const t = line.trim();
    if (t.length > 0) return t;
  }
  return '';
}

function sourceJobIdFromUrl(url: string): string {
  // <base>/<channel>/<message_id> -> "<channel>:<message_id>"
  const m = url.match(/chat\.example\.com\/([^/]+)\/(\d+)/i);
  if (m) return `${m[1]}:${m[2]}`;
  return url;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
