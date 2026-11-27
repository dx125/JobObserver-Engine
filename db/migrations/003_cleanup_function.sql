-- Hard-delete expired jobs (sources and skills go with them). A job with at least one
-- non-chat source uses p_max_age_days; a chat-only job uses p_max_chat_age_days.
-- p_now fixes the clock; null means now().

create or replace function public.cleanup_old_jobs(
  p_max_age_days integer default 10,
  p_limit integer default 5000,
  p_max_chat_age_days integer default 10,
  p_now timestamptz default null
)
returns integer
language plpgsql
set search_path = public
as $$
declare
  v_now timestamptz := coalesce(p_now, now());
  v_deleted integer;
begin
  if p_max_age_days < 1 then
    raise exception 'p_max_age_days must be >= 1, got %', p_max_age_days;
  end if;
  if p_max_chat_age_days < 1 then
    raise exception 'p_max_chat_age_days must be >= 1, got %', p_max_chat_age_days;
  end if;
  if p_limit < 1 then
    raise exception 'p_limit must be >= 1, got %', p_limit;
  end if;

  with stale as (
    select j.id
      from public.jobs j
      where (
        case
          when exists (
            select 1 from public.job_sources s
             where s.job_id = j.id and s.source_type <> 'chat'
          )
            then coalesce(j.posted_at, j.first_seen_at) < v_now - (p_max_age_days || ' days')::interval
          else
            coalesce(j.posted_at, j.first_seen_at) < v_now - (p_max_chat_age_days || ' days')::interval
        end
      )
      limit p_limit
  )
  delete from public.jobs j using stale s where j.id = s.id;

  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;
