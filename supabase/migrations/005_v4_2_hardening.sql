-- KeyDrift v4.2.0 — Non-destructive RLS InitPlan, Index & RPC Security Hardening
-- Zero DROP statements, zero table/row deletions, 100% backward compatible.

-- 1) Eliminate all 12 auth_rls_initplan warnings by wrapping auth.uid() in (select auth.uid())
alter policy profiles_insert_own on public.profiles
  with check ((select auth.uid()) = id);
alter policy profiles_select_own on public.profiles
  using ((select auth.uid()) = id);
alter policy profiles_update_own on public.profiles
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

alter policy races_insert_own on public.races
  with check ((select auth.uid()) = user_id);
alter policy races_select_own on public.races
  using ((select auth.uid()) = user_id);

alter policy inv_insert_sender on public.room_invitations
  with check (((select auth.uid()) = from_user_id) and (from_user_id <> to_user_id));
alter policy inv_select_parties on public.room_invitations
  using (((select auth.uid()) = from_user_id) or ((select auth.uid()) = to_user_id));
alter policy inv_update_parties on public.room_invitations
  using (((select auth.uid()) = to_user_id) or ((select auth.uid()) = from_user_id))
  with check (((select auth.uid()) = to_user_id) or ((select auth.uid()) = from_user_id));

alter policy rp_delete_own on public.room_participants
  using ((select auth.uid()) = user_id);
alter policy rp_update_own on public.room_participants
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter policy rooms_select_member on public.rooms
  using (((select auth.uid()) = host_id) or public.is_room_member(id));
alter policy rooms_update_host on public.rooms
  using ((select auth.uid()) = host_id)
  with check ((select auth.uid()) = host_id);

-- 2) Partial covering index for public All-Time Leaderboard sorting
create index if not exists idx_profiles_leaderboard_sort
  on public.profiles (best_wpm desc, best_accuracy desc, wins desc, total_races desc)
  where total_races > 0 and coalesce(is_public, true) = true;

-- 3) Protect room winner & host ownership fields from direct host PATCH tampering
create or replace function public.protect_room_winner_fields()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_setting('keydrift.allow_stats_update', true) is distinct from 'on' then
    new.host_id := old.host_id;
    new.code := old.code;
    new.winner_id := old.winner_id;
    new.winner_username := old.winner_username;
    new.winner_display_name := old.winner_display_name;
    new.winner_wpm := old.winner_wpm;
    new.winner_accuracy := old.winner_accuracy;
    new.winner_vehicle := old.winner_vehicle;
    if old.status = 'finished' then
      new.status := old.status;
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function public.protect_room_winner_fields() from public, anon, authenticated;

do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'trg_rooms_protect_winner'
      and tgrelid = 'public.rooms'::regclass
  ) then
    create trigger trg_rooms_protect_winner
      before update on public.rooms
      for each row execute function public.protect_room_winner_fields();
  end if;
end;
$$;

-- 4) Fix privacy leak: private profiles (is_public = false) cannot be looked up by username
create or replace function public.find_public_player_by_username(p_username text)
returns table(id uuid, username text, display_name text, avatar text, selected_vehicle text)
language sql
security definer
set search_path = public
as $$
  select id, username, display_name, avatar, selected_vehicle
  from public.profiles
  where lower(username) = lower(trim(p_username))
    and coalesce(is_public, true) = true
  limit 1;
$$;

-- 5) Harden create_private_room uniqueness guarantee
create or replace function public.create_private_room(
  p_duration_sec integer,
  p_difficulty text,
  p_passage_text text,
  p_vehicle_id text,
  p_vehicle_livery jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_prof public.profiles;
  v_recent_cnt integer;
  v_code text;
  v_room public.rooms;
  v_alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  i integer;
  attempts integer := 0;
begin
  if v_uid is null then
    raise exception 'Sign in to create a private racing room.';
  end if;

  select count(*) into v_recent_cnt
  from public.rooms
  where host_id = v_uid and created_at > now() - interval '10 minutes';

  if v_recent_cnt >= 6 then
    raise exception 'Too many rooms created recently. Please wait a few minutes.';
  end if;

  select * into v_prof from public.profiles where id = v_uid;
  if v_prof.id is null then
    raise exception 'Player profile not found.';
  end if;

  if char_length(trim(coalesce(p_passage_text, ''))) < 15 then
    raise exception 'Room passage text is too short.';
  end if;

  loop
    attempts := attempts + 1;
    v_code := '';
    for i in 1..6 loop
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::integer, 1);
    end loop;
    exit when not exists (select 1 from public.rooms where code = v_code) or attempts > 20;
  end loop;

  if exists (select 1 from public.rooms where code = v_code) then
    raise exception 'Could not allocate a unique room code. Please try again.';
  end if;

  insert into public.rooms (code, host_id, status, passage_text, duration_sec, difficulty)
  values (
    v_code, v_uid, 'lobby',
    substr(trim(p_passage_text), 1, 2000),
    least(300, greatest(15, coalesce(p_duration_sec, 45))),
    coalesce(nullif(trim(p_difficulty), ''), 'medium')
  )
  returning * into v_room;

  insert into public.room_participants (
    room_id, user_id, username, display_name, avatar, vehicle_id, vehicle_livery, is_ready
  ) values (
    v_room.id, v_uid, v_prof.username, v_prof.display_name, v_prof.avatar,
    coalesce(nullif(trim(p_vehicle_id), ''), v_prof.selected_vehicle),
    coalesce(p_vehicle_livery, '{}'::jsonb),
    true
  );

  return to_jsonb(v_room);
end;
$$;

-- 6) Harden join_room_by_code null profile check
create or replace function public.join_room_by_code(
  p_code text,
  p_vehicle_id text,
  p_vehicle_livery jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_room public.rooms;
  v_prof public.profiles;
  v_count integer;
begin
  if v_uid is null then
    raise exception 'Sign in to join a private racing room.';
  end if;
  if char_length(v_code) <> 6 then
    raise exception 'Enter a valid 6-character room code.';
  end if;

  select * into v_room from public.rooms where code = v_code for update;
  if v_room.id is null then
    raise exception 'Room code not found. Double-check the code with your friend.';
  end if;
  if v_room.expires_at < now() then
    raise exception 'This racing room has expired.';
  end if;
  if v_room.status = 'cancelled' then
    raise exception 'This racing room was cancelled by the host.';
  end if;

  select * into v_prof from public.profiles where id = v_uid;
  if v_prof.id is null then
    raise exception 'Player profile not found.';
  end if;

  if exists (select 1 from public.room_participants where room_id = v_room.id and user_id = v_uid) then
    update public.room_participants
    set vehicle_id = coalesce(nullif(trim(p_vehicle_id), ''), v_prof.selected_vehicle),
        vehicle_livery = coalesce(p_vehicle_livery, '{}'::jsonb)
    where room_id = v_room.id and user_id = v_uid;
    return to_jsonb(v_room);
  end if;

  if v_room.status <> 'lobby' then
    raise exception 'This race has already started or finished.';
  end if;

  select count(*) into v_count from public.room_participants where room_id = v_room.id;
  if v_count >= v_room.max_players then
    raise exception 'This room is full.';
  end if;

  insert into public.room_participants (
    room_id, user_id, username, display_name, avatar, vehicle_id, vehicle_livery, is_ready
  ) values (
    v_room.id, v_uid, v_prof.username, v_prof.display_name, v_prof.avatar,
    coalesce(nullif(trim(p_vehicle_id), ''), v_prof.selected_vehicle),
    coalesce(p_vehicle_livery, '{}'::jsonb),
    false
  );

  return to_jsonb(v_room);
end;
$$;

-- 7) Harden finish_multiplayer_race (block cancelled/lobby rooms + allow protected winner write)
create or replace function public.finish_multiplayer_race(p_room_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.rooms;
  v_winner public.room_participants;
begin
  if not public.is_room_member(p_room_id) then
    raise exception 'Not a participant of this room.';
  end if;

  select * into v_room from public.rooms where id = p_room_id for update;
  if v_room.id is null then raise exception 'Room not found.'; end if;

  if v_room.status = 'cancelled' or v_room.status = 'lobby' then
    return to_jsonb(v_room);
  end if;

  if v_room.status = 'finished' and v_room.winner_id is not null then
    return to_jsonb(v_room);
  end if;

  select * into v_winner
  from public.room_participants
  where room_id = p_room_id
  order by finished_at asc nulls last, net_wpm desc, accuracy desc, updated_at asc
  limit 1;

  if v_winner.user_id is null then
    return to_jsonb(v_room);
  end if;

  perform set_config('keydrift.allow_stats_update', 'on', true);
  update public.rooms
  set status = 'finished',
      winner_id = v_winner.user_id,
      winner_username = v_winner.username,
      winner_display_name = v_winner.display_name,
      winner_wpm = v_winner.net_wpm,
      winner_accuracy = v_winner.accuracy,
      winner_vehicle = v_winner.vehicle_id
  where id = p_room_id
  returning * into v_room;

  update public.profiles
  set wins = wins + 1
  where id = v_winner.user_id;
  perform set_config('keydrift.allow_stats_update', 'off', true);

  return to_jsonb(v_room);
end;
$$;

-- 8) Harden submit_race_result (verify client_race_id owner & room membership)
create or replace function public.submit_race_result(
  p_client_race_id uuid,
  p_mode text,
  p_label text,
  p_difficulty text,
  p_category text,
  p_lang text,
  p_duration_sec integer,
  p_net_wpm integer,
  p_raw_wpm integer,
  p_accuracy numeric,
  p_consistency integer,
  p_errors integer,
  p_correct_chars integer,
  p_total_chars integer,
  p_vehicle_id text,
  p_punct boolean,
  p_nums boolean,
  p_exam_passed boolean default null::boolean,
  p_is_daily boolean default false,
  p_room_id uuid default null::uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_existing_id uuid;
  v_existing_uid uuid;
  v_race_id uuid;
  v_calc_net integer;
  v_calc_raw integer;
begin
  if v_uid is null then
    raise exception 'Authentication required to submit race results.';
  end if;

  if p_client_race_id is not null then
    select id, user_id into v_existing_id, v_existing_uid
    from public.races
    where client_race_id = p_client_race_id;
    if v_existing_id is not null then
      if v_existing_uid <> v_uid then
        raise exception 'Invalid race submission identifier.';
      end if;
      return jsonb_build_object('ok', true, 'id', v_existing_id, 'duplicate', true);
    end if;
  end if;

  if p_room_id is not null and not public.is_room_member(p_room_id) then
    raise exception 'Not a participant of this room.';
  end if;

  if p_duration_sec < 1 or p_duration_sec > 3600 then
    raise exception 'Invalid race duration.';
  end if;
  if p_correct_chars < 0 or p_total_chars < 0 or p_correct_chars > p_total_chars then
    raise exception 'Invalid character counts.';
  end if;
  if p_accuracy < 0 or p_accuracy > 100 then
    raise exception 'Invalid accuracy percentage.';
  end if;

  v_calc_net := round((p_correct_chars / 5.0) / greatest(p_duration_sec / 60.0, 0.02))::integer;
  v_calc_raw := round((p_total_chars / 5.0) / greatest(p_duration_sec / 60.0, 0.02))::integer;

  if p_net_wpm > 350 or p_raw_wpm > 400 or p_net_wpm > (v_calc_net + 18) or p_raw_wpm > (v_calc_raw + 22) then
    raise exception 'Submitted WPM failed server-side consistency validation.';
  end if;

  insert into public.races (
    client_race_id, room_id, user_id, mode, label, difficulty, category, lang,
    duration_sec, net_wpm, raw_wpm, accuracy, consistency, errors,
    correct_chars, total_chars, vehicle_id, punct, nums, exam_passed, is_daily
  ) values (
    p_client_race_id, p_room_id, v_uid,
    coalesce(nullif(trim(p_mode), ''), 'time'),
    substr(coalesce(p_label, ''), 1, 64),
    coalesce(nullif(trim(p_difficulty), ''), 'medium'),
    coalesce(nullif(trim(p_category), ''), 'common'),
    coalesce(nullif(trim(p_lang), ''), 'en200'),
    p_duration_sec,
    least(350, greatest(0, p_net_wpm)),
    least(400, greatest(0, p_raw_wpm)),
    round(p_accuracy, 2),
    least(100, greatest(0, coalesce(p_consistency, 0))),
    greatest(0, coalesce(p_errors, 0)),
    p_correct_chars,
    p_total_chars,
    coalesce(nullif(trim(p_vehicle_id), ''), 'mahindra-thar'),
    coalesce(p_punct, false),
    coalesce(p_nums, false),
    p_exam_passed,
    coalesce(p_is_daily, false)
  )
  returning id into v_race_id;

  return jsonb_build_object('ok', true, 'id', v_race_id, 'duplicate', false);
end;
$$;
