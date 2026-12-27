-- ════════════════════════════════════════════════════════════════
-- KeyDrift v4.0.0 — Safe Idempotent Upgrade Migration
-- Run inside Supabase Dashboard -> SQL Editor AFTER supabase/schema.sql
-- Adds: Prince Royale default, profile privacy toggle (is_public),
-- consent metadata, anti-spam race cooldown, balanced progressive XP
-- calculation, and privacy-aware public leaderboard views.
-- ════════════════════════════════════════════════════════════════

-- 1. Profile privacy, consent & Prince Royale default theme
alter table public.profiles add column if not exists is_public boolean not null default true;
alter table public.profiles add column if not exists consent_version text not null default '';
alter table public.profiles add column if not exists consent_at timestamptz;
alter table public.profiles alter column theme set default 'prince-royale';
alter table public.profiles alter column unlocked_vehicles set default '["mahindra-thar","maruti-swift","mahindra-scorpio","apex-hatch","kuro-s14"]'::jsonb;

-- 2. Balanced progressive XP calculation & anti-spam minimum gates
create or replace function public.sync_profile_after_race()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  new_best_wpm integer;
  new_avg_wpm integer;
  new_best_acc numeric(5,2);
  new_avg_acc numeric(5,2);
  new_total integer;
  new_time integer;
  new_words integer;
  earned_xp integer;
  diff_mult numeric;
  prev_best_wpm integer := 0;
begin
  select coalesce(best_wpm, 0) into prev_best_wpm from public.profiles where id = new.user_id;

  select
    coalesce(max(net_wpm) filter (where accuracy >= 80), 0),
    coalesce(round(avg(net_wpm))::integer, 0),
    coalesce(max(accuracy), 0),
    coalesce(round(avg(accuracy)::numeric, 2), 0),
    count(*)::integer,
    coalesce(sum(duration_sec), 0)::integer,
    coalesce(round(sum(correct_chars) / 5.0), 0)::integer
  into new_best_wpm, new_avg_wpm, new_best_acc, new_avg_acc, new_total, new_time, new_words
  from public.races
  where user_id = new.user_id;

  diff_mult := case new.difficulty when 'hard' then 1.25 when 'easy' then 0.85 else 1.0 end;

  -- Minimum race gate (prevents restart-spamming XP)
  earned_xp := case
    when new.total_chars >= 30 and new.duration_sec >= 10 then
      least(180, greatest(8,
        round((
          round(least(200, new.net_wpm) * 0.45) +
          round(least(800, new.correct_chars) / 14.0) +
          case when new.accuracy >= 98 then 18 when new.accuracy >= 95 then 10 when new.accuracy >= 90 then 5 else 0 end
        ) * diff_mult)::integer +
        case when new.accuracy >= 80 and new.net_wpm > prev_best_wpm then 25 else 0 end +
        case when coalesce(new.exam_passed, false) then 35 else 0 end +
        case when new.is_daily then 25 else 0 end
      ))
    else 0
  end;

  perform set_config('keydrift.allow_stats_update', 'on', true);
  update public.profiles
  set
    best_wpm = greatest(best_wpm, new_best_wpm),
    avg_wpm = new_avg_wpm,
    best_accuracy = greatest(best_accuracy, new_best_acc),
    avg_accuracy = new_avg_acc,
    total_races = new_total,
    total_time_sec = new_time,
    total_words = new_words,
    xp = xp + earned_xp
  where id = new.user_id;
  perform set_config('keydrift.allow_stats_update', 'off', true);
  return new;
end;
$$;

-- 3. Privacy-aware public leaderboard (hides profiles with is_public = false)
drop view if exists public.leaderboard_public;
create view public.leaderboard_public
with (security_invoker = false) as
select
  p.id,
  p.username,
  p.display_name,
  p.avatar,
  case when p.show_country then p.country else '' end as country,
  p.selected_vehicle,
  coalesce(p.vehicle_custom -> p.selected_vehicle, '{}'::jsonb) as vehicle_livery,
  p.best_wpm,
  p.avg_wpm,
  p.best_accuracy,
  p.avg_accuracy,
  p.total_races,
  p.wins,
  p.xp,
  p.achievements,
  jsonb_build_object(
    'instagram', case when coalesce((p.social_links->'instagram'->>'public')::boolean, false) then coalesce(p.social_links->'instagram'->>'url', '') else '' end,
    'youtube',   case when coalesce((p.social_links->'youtube'->>'public')::boolean, false)   then coalesce(p.social_links->'youtube'->>'url', '')   else '' end,
    'website',   case when coalesce((p.social_links->'website'->>'public')::boolean, false)   then coalesce(p.social_links->'website'->>'url', '')   else '' end
  ) as public_socials,
  p.updated_at
from public.profiles p
where p.total_races > 0 and coalesce(p.is_public, true) = true
order by p.best_wpm desc, p.best_accuracy desc, p.wins desc, p.total_races desc;

grant select on public.leaderboard_public to anon, authenticated;

-- 4. Update get_leaderboard RPC to respect is_public = true
create or replace function public.get_leaderboard(period text default 'all', max_rows integer default 50)
returns table (
  id uuid,
  username text,
  display_name text,
  avatar text,
  country text,
  selected_vehicle text,
  vehicle_livery jsonb,
  best_wpm integer,
  avg_wpm integer,
  accuracy numeric,
  total_races bigint,
  wins integer,
  xp integer,
  achievements jsonb,
  public_socials jsonb
)
language sql
security definer
set search_path = public
as $$
  with filtered_races as (
    select r.*
    from public.races r
    where
      case
        when period = 'today' then r.created_at >= date_trunc('day', now())
        when period = 'week'  then r.created_at >= now() - interval '7 days'
        else true
      end
      and r.accuracy >= 80
  ),
  agg as (
    select
      user_id,
      max(net_wpm) as top_wpm,
      round(avg(net_wpm))::integer as mean_wpm,
      round(avg(accuracy)::numeric, 1) as avg_acc,
      count(*) as race_cnt
    from filtered_races
    group by user_id
  )
  select
    p.id,
    p.username,
    p.display_name,
    p.avatar,
    case when p.show_country then p.country else '' end as country,
    p.selected_vehicle,
    coalesce(p.vehicle_custom -> p.selected_vehicle, '{}'::jsonb) as vehicle_livery,
    a.top_wpm as best_wpm,
    a.mean_wpm as avg_wpm,
    a.avg_acc as accuracy,
    a.race_cnt as total_races,
    p.wins,
    p.xp,
    p.achievements,
    jsonb_build_object(
      'instagram', case when coalesce((p.social_links->'instagram'->>'public')::boolean, false) then coalesce(p.social_links->'instagram'->>'url', '') else '' end,
      'youtube',   case when coalesce((p.social_links->'youtube'->>'public')::boolean, false)   then coalesce(p.social_links->'youtube'->>'url', '')   else '' end,
      'website',   case when coalesce((p.social_links->'website'->>'public')::boolean, false)   then coalesce(p.social_links->'website'->>'url', '')   else '' end
    ) as public_socials
  from agg a
  join public.profiles p on p.id = a.user_id
  where coalesce(p.is_public, true) = true
  order by a.top_wpm desc, a.avg_acc desc, p.wins desc, a.race_cnt desc
  limit greatest(1, least(100, max_rows));
$$;

grant execute on function public.get_leaderboard(text, integer) to anon, authenticated;

-- 5. Anti-spam cooldown guard inside submit_race_result (max 1 race per 8 seconds)
create or replace function public.check_race_submission_rate()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (
    select 1 from public.races
    where user_id = new.user_id
      and created_at > now() - interval '8 seconds'
  ) then
    raise exception 'Please wait a moment before submitting another race.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_races_rate_limit on public.races;
create trigger trg_races_rate_limit
  before insert on public.races
  for each row execute function public.check_race_submission_rate();
