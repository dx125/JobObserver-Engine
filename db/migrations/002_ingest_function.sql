-- Upsert one posting: exact source match, then canonical key match, then insert; always
-- keeps provenance. p_now fixes the clock; null means now().

create or replace function public.ingest_one_job(
  p_connector_id text,
  p_instance_key text,
  p_source_job_id text,
  p_source_url text,
  p_canonical_url text,
  p_source_type text,
  p_canonical_key text,
  p_title text,
  p_company_name text,
  p_company_normalized text,
  p_location_raw text,
  p_location_country_codes text[],
  p_remote_type text,
  p_remote_scope text,
  p_employment_type text,
  p_seniority text,
  p_salary_min integer,
  p_salary_max integer,
  p_salary_currency text,
  p_description_html text,
  p_description_text text,
  p_skills text[],
  p_posted_at timestamptz,
  p_raw_ingest_id uuid,
  p_now timestamptz default null
) returns table (job_id uuid, was_duplicate boolean)
language plpgsql
set search_path = public
as $$
declare
  v_now timestamptz := coalesce(p_now, now());
  v_existing_job_id uuid;
  v_job_id uuid;
  v_was_duplicate boolean := false;
begin
  -- Stage 1: exact source match.
  select js.job_id into v_existing_job_id
  from public.job_sources js
  where js.connector_id = p_connector_id
    and js.instance_key = p_instance_key
    and js.source_job_id = p_source_job_id
  limit 1;

  if v_existing_job_id is not null then
    update public.jobs
       set title = p_title,
           company_name = p_company_name,
           company_normalized = p_company_normalized,
           location_raw = p_location_raw,
           location_country_codes = p_location_country_codes,
           remote_type = p_remote_type,
           remote_scope = p_remote_scope,
           employment_type = p_employment_type,
           seniority = p_seniority,
           salary_min = p_salary_min,
           salary_max = p_salary_max,
           salary_currency = p_salary_currency,
           description_html = p_description_html,
           description_text = p_description_text,
           posted_at = coalesce(p_posted_at, posted_at),
           last_seen_at = v_now,
           canonical_url = coalesce(p_canonical_url, canonical_url)
     where id = v_existing_job_id;

    update public.job_sources
       set source_url = p_source_url,
           source_type = p_source_type,
           source_posted_at = p_posted_at,
           last_seen_at = v_now,
           raw_ingest_id = p_raw_ingest_id
     where connector_id = p_connector_id
       and instance_key = p_instance_key
       and source_job_id = p_source_job_id;

    return query select v_existing_job_id, true;
    return;
  end if;

  -- Stage 2: canonical key dedup.
  select id into v_existing_job_id
  from public.jobs
  where canonical_key = p_canonical_key
  limit 1;

  if v_existing_job_id is not null then
    v_job_id := v_existing_job_id;
    v_was_duplicate := true;
    update public.jobs
       set last_seen_at = v_now,
           canonical_url = coalesce(canonical_url, p_canonical_url)
     where id = v_job_id;
  else
    insert into public.jobs (
      canonical_key, title, company_name, company_normalized,
      location_raw, location_country_codes,
      remote_type, remote_scope, employment_type, seniority,
      salary_min, salary_max, salary_currency,
      description_html, description_text, posted_at,
      first_seen_at, last_seen_at, status, canonical_url
    ) values (
      p_canonical_key, p_title, p_company_name, p_company_normalized,
      p_location_raw, p_location_country_codes,
      p_remote_type, p_remote_scope, p_employment_type, p_seniority,
      p_salary_min, p_salary_max, p_salary_currency,
      p_description_html, p_description_text, p_posted_at,
      v_now, v_now, 'active', p_canonical_url
    )
    returning id into v_job_id;
  end if;

  insert into public.job_sources (
    job_id, connector_id, instance_key, source_job_id,
    source_url, source_type, source_posted_at, last_seen_at, raw_ingest_id
  ) values (
    v_job_id, p_connector_id, p_instance_key, p_source_job_id,
    p_source_url, p_source_type, p_posted_at, v_now, p_raw_ingest_id
  )
  on conflict (connector_id, instance_key, source_job_id) do update
     set source_url = excluded.source_url,
         last_seen_at = v_now,
         raw_ingest_id = excluded.raw_ingest_id;

  if p_skills is not null then
    insert into public.job_skills (job_id, skill)
    select v_job_id, unnest(p_skills)
    on conflict do nothing;
  end if;

  return query select v_job_id, v_was_duplicate;
end;
$$;
