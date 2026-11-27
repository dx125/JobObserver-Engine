// IT-relevance filter for aggregator feeds.
//
// Aggregator feeds mix verticals (sales, hospitality, retail, healthcare).
// This is a plain keyword heuristic: cheap and explainable. The title carries
// most of the weight and the description is a tiebreaker.

const ALLOW_TITLE = [
  // Generic engineering
  'software', 'developer', 'engineer', 'programmer', 'sde', 'swe',
  'backend', 'back-end', 'back end', 'frontend', 'front-end', 'front end',
  'full stack', 'fullstack', 'full-stack',
  'mobile', 'ios', 'android',
  'devops', 'sre', 'site reliability', 'platform', 'infrastructure',
  'cloud', 'data', 'analytics',
  'security', 'cybersecurity', 'infosec', 'appsec',
  'qa', 'quality assurance', 'test automation', 'sdet',
  'database', 'dba', 'etl',
  'architect',
  // Languages / stacks
  'c#', 'csharp', '.net', 'dotnet', 'asp.net', 'aspnet', 'wpf', 'wcf', 'xamarin', 'maui',
  'java ', 'kotlin', 'scala', 'spring',
  'python', 'django', 'flask', 'fastapi',
  'javascript', 'typescript', 'node.js', 'nodejs', 'node ',
  'react', 'angular', 'vue', 'svelte', 'next.js', 'nestjs',
  'flutter', 'dart',
  'golang', ' go ', 'rust', 'ruby', 'rails', 'php', 'laravel',
  'c++', 'embedded', 'firmware',
  'salesforce', 'sap', 'oracle',
  // Cloud / ops
  'aws', 'azure', 'gcp', 'kubernetes', 'k8s', 'docker', 'terraform',
];

const ALLOW_DESCRIPTION = [
  ...ALLOW_TITLE,
  'api', 'microservices', 'rest', 'graphql', 'sql', 'nosql',
  'codebase', 'repository', 'pull request',
];

const DENY_TITLE = [
  'cashier', 'waiter', 'waitress', 'bartender', 'barista',
  'chef', 'cook', 'dishwasher', 'server',
  'driver', 'truck driver', 'delivery',
  'warehouse', 'forklift', 'picker', 'packer',
  'nurse', 'nursing', 'cna', 'caregiver', 'medical assistant',
  'teacher', 'tutor', 'educator', 'preschool',
  'retail', 'sales associate', 'cashier', 'store associate',
  'hospitality', 'housekeeping', 'janitor', 'cleaner',
  'construction', 'plumber', 'electrician', 'carpenter', 'welder',
  'accountant', 'bookkeeper', 'payroll clerk', 'auditor',
  'lawyer', 'attorney', 'paralegal',
  'recruiter', 'talent acquisition',
  'real estate', 'realtor',
  'security guard',
];

function containsAny(haystack: string, needles: string[]): string | null {
  for (const n of needles) {
    if (haystack.includes(n)) return n;
  }
  return null;
}

export interface ItRelevanceResult {
  isMatch: boolean;
  reason: string;
}

/**
 * Decide whether a job posting is IT-relevant enough to ingest.
 *
 * Rules (in order):
 *   1. Deny-hit on title → reject. Catches clearly non-IT roles even if the
 *      description happens to contain technical jargon (e.g. "Cashier wanted
 *      to use our point-of-sale software").
 *   2. Allow-hit on title → accept. Strongest positive signal.
 *   3. Allow-hit on description (non-empty) → accept. Saves jobs whose title
 *      is generic ("Engineer III") but body lists tech.
 *   4. Otherwise → reject.
 *
 * Matching is case-insensitive and substring-based. Phrases like "go " include
 * a trailing space to avoid false positives on words like "googleplex".
 */
export function isLikelyItJob(
  title: string | null | undefined,
  description?: string | null,
): ItRelevanceResult {
  const t = (title ?? '').toLowerCase();
  const d = (description ?? '').toLowerCase();

  if (!t) return { isMatch: false, reason: 'empty_title' };

  const denyHit = containsAny(t, DENY_TITLE);
  if (denyHit) return { isMatch: false, reason: `deny_title:${denyHit.trim()}` };

  const titleHit = containsAny(t, ALLOW_TITLE);
  if (titleHit) return { isMatch: true, reason: `allow_title:${titleHit.trim()}` };

  if (d) {
    const descHit = containsAny(d, ALLOW_DESCRIPTION);
    if (descHit) return { isMatch: true, reason: `allow_description:${descHit.trim()}` };
  }

  return { isMatch: false, reason: 'no_match' };
}
