export type RemoteType = 'remote' | 'hybrid' | 'onsite' | 'unknown';
export type RemoteScope = 'worldwide' | 'region' | 'country' | 'unknown';
export type EmploymentType =
  | 'full_time'
  | 'part_time'
  | 'contract'
  | 'temporary'
  | 'internship'
  | 'unknown';
export type Seniority =
  | 'intern'
  | 'junior'
  | 'mid'
  | 'senior'
  | 'staff'
  | 'principal'
  | 'lead'
  | 'manager'
  | 'unknown';
export type JobStatus = 'active' | 'closed' | 'expired';

export interface NormalizedJob {
  source_job_id: string;
  source_url: string;
  canonical_url: string | null;
  title: string;
  company_name: string;
  company_normalized: string;
  location_raw: string | null;
  location_country_codes: string[];
  remote_type: RemoteType;
  remote_scope: RemoteScope;
  employment_type: EmploymentType;
  seniority: Seniority;
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string | null;
  description_html: string | null;
  description_text: string;
  skills: string[];
  posted_at: string | null;
  metadata: Record<string, unknown>;
}

export interface CanonicalJob extends NormalizedJob {
  id: string;
  canonical_key: string;
  first_seen_at: string;
  last_seen_at: string;
  status: JobStatus;
  quality_score: number;
}
