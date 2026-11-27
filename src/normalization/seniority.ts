import type { Seniority } from '../domain/index.js';

const PATTERNS: Array<[RegExp, Seniority]> = [
  [/\b(intern|internship)\b/i, 'intern'],
  [/\b(jr\.?|junior|entry[- ]level|associate)\b/i, 'junior'],
  [/\b(sr\.?|senior)\b/i, 'senior'],
  [/\b(staff)\b/i, 'staff'],
  [/\b(principal)\b/i, 'principal'],
  [/\b(lead|tech\s+lead)\b/i, 'lead'],
  [/\b(manager|head\s+of)\b/i, 'manager'],
];

export function extractSeniority(title: string, fallback: string = ''): Seniority {
  const text = `${title} ${fallback}`;
  for (const [re, level] of PATTERNS) {
    if (re.test(text)) return level;
  }
  if (/\bii\b/i.test(title)) return 'mid';
  if (/\biii\b/i.test(title)) return 'senior';
  return 'unknown';
}
