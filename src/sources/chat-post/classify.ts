// Keyword-based, deterministic classifier for free-text posts.
//
// Two questions, in order:
//   1. Is this a CV / "open to work" post? CVs must not end up in the jobs catalog.
//   2. If not a CV, is it a job listing?
//
// Confidence scoring is intentionally crude.

import type { ClassificationResult } from './types.js';

// Strong CV signals (first-person availability statements).
const CV_SIGNALS = [
  /\bopen[\s-]?to[\s-]?work\b/i,
  /\blooking for (a |an )?(new |full[\s-]?time |part[\s-]?time |remote )?(job|position|role|opportunit)/i,
  /\bavailable (for|to) (hire|work|new opportunit)/i,
  /\bseeking (a |new )?(role|position|opportunit)/i,
  /\bmy (cv|resume|portfolio)\b/i,
  /\b(I'?m|I am) (a |an )?(senior|junior|mid|lead)?\s?(developer|engineer|designer|qa|tester|analyst)/i,
  /\bexperience: \d+\s?(year|yr)/i,
];

// First-person pronouns: a tiebreaker, not a standalone signal.
const FIRST_PERSON = /\b(I am|I'?m|my|me|myself)\b/gi;
const FIRST_PERSON_PLURAL_HIRING = /\b(we are|we're|our team|our company|join us)\b/gi;

const JOB_SIGNALS = [
  /\b(hiring|we'?re hiring|job opening|vacancy|vacancies|opening|join (our|the) team|apply (now|here|via)|apply at|career|careers)\b/i,
  /\b(full[\s-]?time|part[\s-]?time|contract|freelance|internship|permanent|contractor)\b/i,
  /\b(remote|onsite|on[\s-]?site|hybrid|relocation|distributed)\b/i,
  /\bsalary\b/i,
  // Currency near number
  /[$€£₽]\s?\d/,
  /\b\d+[k,.]?\s*(?:k|thousand|usd|eur|gbp|per|\/|hour|month|year)/i,
];

// Role mention.
const JOB_TITLE_HINTS = /\b(developer|engineer|programmer|architect|devops|sre|qa|tester|designer|manager|analyst|scientist|backend|frontend|fullstack|full[\s-]?stack)\b/i;

// Apply-link signal.
const APPLY_LINK_HINT = /(jobs\.|careers?\.)/i;

const NEGATIVE_SIGNALS = [
  /\b(advertis(e|ing|ement)|sponsored|promo|webinar|course|giveaway)\b/i,
  /\b(channel update|join us on)\b/i,
];

export function classify(text: string): ClassificationResult {
  if (!text || text.trim().length < 30) {
    return { is_job: false, is_cv: false, confidence: 0, reasons: ['too_short'] };
  }

  const reasons: string[] = [];
  let cvScore = 0;
  let jobScore = 0;

  for (const re of CV_SIGNALS) {
    if (re.test(text)) {
      cvScore += 0.35;
      reasons.push(`cv:${re.source.slice(0, 40)}`);
    }
  }
  for (const re of JOB_SIGNALS) {
    if (re.test(text)) {
      jobScore += 0.2;
      reasons.push(`job:${re.source.slice(0, 30)}`);
    }
  }
  if (JOB_TITLE_HINTS.test(text)) {
    jobScore += 0.2;
    reasons.push('job:title-hint');
  }
  if (APPLY_LINK_HINT.test(text)) {
    jobScore += 0.15;
    reasons.push('job:apply-link');
  }
  for (const re of NEGATIVE_SIGNALS) {
    if (re.test(text)) {
      jobScore -= 0.3;
      reasons.push(`neg:${re.source.slice(0, 30)}`);
    }
  }

  const firstPersonCount = (text.match(FIRST_PERSON) ?? []).length;
  const hiringCount = (text.match(FIRST_PERSON_PLURAL_HIRING) ?? []).length;
  if (firstPersonCount >= 3 && hiringCount === 0) {
    cvScore += 0.2;
    reasons.push('cv:first-person-heavy');
  }
  if (hiringCount >= 1) {
    jobScore += 0.15;
    reasons.push('job:hiring-language');
  }

  cvScore = clamp01(cvScore);
  jobScore = clamp01(jobScore);

  // Thresholds favor recall: 0.30 is roughly title-hint plus one signal, or two signals.
  const isCv = cvScore >= 0.5 && cvScore > jobScore;
  const isJob = !isCv && jobScore >= 0.3;
  const confidence = isCv ? cvScore : isJob ? jobScore : Math.max(cvScore, jobScore);

  return { is_job: isJob, is_cv: isCv, confidence, reasons };
}

function clamp01(n: number): number {
  if (n < 0) return 0;
  if (n > 1) return 1;
  return n;
}
