-- Schema. Requires PostgreSQL 13+ (built-in gen_random_uuid); no extensions.

-- Source format registry.
create table public.source_connectors (
  id uuid primary key default gen_random_uuid(),
  connector_id text not null unique,
  version text not null,
  display_name text not null,
  runtime text not null default 'node',
  source_type text not null,
  manifest_json jsonb not null,
  status text not null default 'active',
  created_at timestamptz not null default now()
);

-- Configured instances of a source format (one board, one feed, one channel).
create table public.source_instances (
  id uuid primary key default gen_random_uuid(),
  connector_id text not null references public.source_connectors(connector_id) on delete restrict,
  instance_key text not null,
  enabled boolean not null default true,
  config_json jsonb not null default '{}'::jsonb,
  cursor_json jsonb,
  last_run_at timestamptz,
  last_success_at timestamptz,
  created_at timestamptz not null default now(),
  unique (connector_id, instance_key)
);

-- Ingest batch metadata (payload bodies are not stored).
create table public.jobs_raw_ingest (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null,
  connector_id text not null,
  instance_key text not null,
  job_count integer not null,
  schema_version text not null,
  received_at timestamptz not null default now(),
  unique (connector_id, instance_key, batch_id)
);

-- Canonical jobs.
create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  canonical_key text not null,
  title text not null,
  company_name text not null,
  company_normalized text not null,
  location_raw text,
  location_country_codes text[] not null default '{}',
  remote_type text not null default 'unknown',
  remote_scope text not null default 'unknown',
  employment_type text not null default 'unknown',
  seniority text not null default 'unknown',
  salary_min integer,
  salary_max integer,
  salary_currency text,
  description_html text,
  description_text text not null default '',
  posted_at timestamptz,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  status text not null default 'active',
  quality_score real not null default 0.5,
  canonical_url text,
  unique (canonical_key)
);

-- Provenance: each canonical job can have many source appearances.
create table public.job_sources (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  connector_id text not null,
  instance_key text not null,
  source_job_id text not null,
  source_url text not null,
  source_type text not null,
  source_posted_at timestamptz,
  last_seen_at timestamptz not null default now(),
  raw_ingest_id uuid references public.jobs_raw_ingest(id) on delete set null,
  unique (connector_id, instance_key, source_job_id)
);

create table public.job_skills (
  job_id uuid not null references public.jobs(id) on delete cascade,
  skill text not null,
  primary key (job_id, skill)
);

create table public.connector_runs (
  id uuid primary key default gen_random_uuid(),
  connector_id text not null,
  instance_key text not null,
  mode text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text,
  stats_json jsonb,
  error_log text
);

create index jobs_posted_at_idx on public.jobs (posted_at desc nulls last);
create index jobs_first_seen_idx on public.jobs (first_seen_at desc);
create index jobs_status_idx on public.jobs (status) where status = 'active';
create index job_sources_job_idx on public.job_sources (job_id);
create index job_sources_connector_idx on public.job_sources (connector_id, instance_key);
create index job_skills_skill_idx on public.job_skills (skill);
create index connector_runs_started_idx
  on public.connector_runs (connector_id, instance_key, started_at desc);
