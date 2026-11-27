/** Output of the classifier, see classify.ts. */
export interface ClassificationResult {
  is_job: boolean;
  is_cv: boolean;
  confidence: number; // 0..1
  reasons: string[];
}
