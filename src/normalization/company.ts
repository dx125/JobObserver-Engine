const SUFFIXES = [
  'inc', 'inc.', 'incorporated',
  'llc', 'l.l.c.',
  'ltd', 'ltd.', 'limited',
  'gmbh', 'ag',
  'sa', 's.a.', 'sas', 's.a.s.',
  'plc',
  'co', 'co.',
  'corp', 'corp.', 'corporation',
  'srl', 's.r.l.',
  'bv', 'b.v.',
  'ab',
  'oy',
  'pty', 'pty.',
];

export function normalizeCompanyName(raw: string): string {
  const lower = raw.toLowerCase().trim();
  const stripped = lower
    .replace(/[®™©]/g, '')
    .replace(/[.,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const tokens = stripped.split(' ').filter(Boolean);
  while (tokens.length > 1 && SUFFIXES.includes(tokens[tokens.length - 1]!)) {
    tokens.pop();
  }
  return tokens.join(' ').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
}
