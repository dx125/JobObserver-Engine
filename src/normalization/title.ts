export function cleanTitle(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-–—:|]+/, '')
    .replace(/[\s\-–—:|]+$/, '')
    .trim();
}
