import type { EmploymentType } from '../domain/index.js';

const MAP: Array<[RegExp, EmploymentType]> = [
  [/\b(full[- ]?time|ft\b|permanent)\b/i, 'full_time'],
  [/\b(part[- ]?time|pt\b)\b/i, 'part_time'],
  [/\b(contract|contractor|freelance)\b/i, 'contract'],
  [/\b(temporary|temp\b)\b/i, 'temporary'],
  [/\b(intern|internship)\b/i, 'internship'],
];

export function mapEmploymentType(input: string | null | undefined): EmploymentType {
  if (!input) return 'unknown';
  for (const [re, type] of MAP) {
    if (re.test(input)) return type;
  }
  return 'unknown';
}
