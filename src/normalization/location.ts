import type { RemoteScope, RemoteType } from '../domain/index.js';

const REMOTE_TOKENS = ['remote', 'work from home', 'wfh', 'fully remote', 'distributed'];
const HYBRID_TOKENS = ['hybrid'];
const ONSITE_TOKENS = ['on-site', 'onsite', 'in-office', 'in office'];

const COUNTRY_NAME_TO_CODE: Record<string, string> = {
  'united states': 'US', usa: 'US', 'u.s.': 'US', 'u.s.a.': 'US', america: 'US',
  'united kingdom': 'GB', uk: 'GB', britain: 'GB', england: 'GB',
  germany: 'DE', deutschland: 'DE',
  france: 'FR',
  spain: 'ES', españa: 'ES',
  italy: 'IT', italia: 'IT',
  netherlands: 'NL', holland: 'NL',
  poland: 'PL',
  portugal: 'PT',
  ireland: 'IE',
  canada: 'CA',
  australia: 'AU',
  india: 'IN',
  brazil: 'BR', brasil: 'BR',
  mexico: 'MX', méxico: 'MX',
  japan: 'JP',
  ukraine: 'UA',
  czechia: 'CZ', 'czech republic': 'CZ',
  romania: 'RO',
  sweden: 'SE',
  denmark: 'DK',
  norway: 'NO',
  finland: 'FI',
  switzerland: 'CH',
  austria: 'AT',
  belgium: 'BE',
  greece: 'GR',
};

const REGION_TOKENS: Record<string, string[]> = {
  europe: ['DE', 'FR', 'ES', 'IT', 'NL', 'PL', 'PT', 'IE', 'GB', 'CZ', 'RO', 'SE', 'DK', 'NO', 'FI', 'CH', 'AT', 'BE', 'GR'],
  emea: ['DE', 'FR', 'ES', 'IT', 'NL', 'PL', 'PT', 'IE', 'GB', 'CZ', 'RO', 'SE', 'DK', 'NO', 'FI', 'CH', 'AT', 'BE', 'GR'],
  eu: ['DE', 'FR', 'ES', 'IT', 'NL', 'PL', 'PT', 'IE', 'CZ', 'RO', 'SE', 'DK', 'FI', 'AT', 'BE', 'GR'],
  americas: ['US', 'CA', 'MX', 'BR'],
  apac: ['AU', 'JP', 'IN'],
  worldwide: [],
  global: [],
  anywhere: [],
};

export function inferRemoteType(locationRaw: string | null | undefined, fallback: string | null = null): RemoteType {
  const text = `${locationRaw ?? ''} ${fallback ?? ''}`.toLowerCase();
  if (HYBRID_TOKENS.some((t) => text.includes(t))) return 'hybrid';
  if (REMOTE_TOKENS.some((t) => text.includes(t))) return 'remote';
  if (ONSITE_TOKENS.some((t) => text.includes(t))) return 'onsite';
  return 'unknown';
}

export function inferRemoteScope(locationRaw: string | null | undefined): RemoteScope {
  const text = (locationRaw ?? '').toLowerCase();
  if (/\bworldwide\b|\bglobal\b|\banywhere\b/.test(text)) return 'worldwide';
  if (/\beurope\b|\bemea\b|\bapac\b|\bamericas\b/.test(text)) return 'region';
  if (parseCountryCodes(locationRaw ?? '').length > 0) return 'country';
  return 'unknown';
}

export function parseCountryCodes(locationRaw: string): string[] {
  if (!locationRaw) return [];
  const text = locationRaw.toLowerCase();
  const found = new Set<string>();
  for (const [name, code] of Object.entries(COUNTRY_NAME_TO_CODE)) {
    const re = new RegExp(`\\b${escapeRegExp(name)}\\b`);
    if (re.test(text)) found.add(code);
  }
  for (const [region, codes] of Object.entries(REGION_TOKENS)) {
    if (text.includes(region)) {
      for (const c of codes) found.add(c);
    }
  }
  const upperMatches = locationRaw.match(/\b[A-Z]{2}\b/g) ?? [];
  for (const m of upperMatches) {
    if (Object.values(COUNTRY_NAME_TO_CODE).includes(m)) found.add(m);
  }
  return Array.from(found).sort();
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
