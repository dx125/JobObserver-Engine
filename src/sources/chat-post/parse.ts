// Parser entry point: normalize, classify, extract.
//
//   - { kind: 'job' }  - goes to ingest
//   - { kind: 'cv' }   - a candidate's post, skipped
//   - { kind: 'skip' } - not a job, skipped

import type { NormalizedJob } from '../../domain/index.js';
import { classify } from './classify.js';
import { extractJob } from './extract.js';
import { normalizeText, type NormalizedText } from './normalize-text.js';
import type { ClassificationResult } from './types.js';

export type ParseResult =
  | {
      kind: 'job';
      job: NormalizedJob;
      classification: ClassificationResult;
      normalized: NormalizedText;
      extraction_confidence: number;
    }
  | { kind: 'cv'; classification: ClassificationResult; normalized: NormalizedText }
  | { kind: 'skip'; classification: ClassificationResult; normalized: NormalizedText };

export interface ParseInput {
  text: string;
  channel: string;
  source_url: string;
  posted_at: string;
}

// Deliberately low: a post with only a title and an apply link is still kept.
const MIN_EXTRACTION_CONFIDENCE = 0.2;

export function parseMessage(input: ParseInput): ParseResult {
  const normalized = normalizeText(input.text);
  const classification = classify(normalized.text);

  if (classification.is_cv) return { kind: 'cv', classification, normalized };
  if (!classification.is_job) return { kind: 'skip', classification, normalized };

  const extracted = extractJob(normalized, {
    channel: input.channel,
    source_url: input.source_url,
    posted_at: input.posted_at,
  });
  if (!extracted || extracted.confidence < MIN_EXTRACTION_CONFIDENCE) {
    return { kind: 'skip', classification, normalized };
  }
  return {
    kind: 'job',
    job: extracted.job,
    classification,
    normalized,
    extraction_confidence: extracted.confidence,
  };
}
