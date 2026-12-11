-- Road Tripping Master: every table, Row Level Security policy, trigger and function.
-- Run once, in one go, in the Supabase SQL editor of an empty project (as postgres, the editor's default).
--
-- Who can do what (PRD.md → Data):
--   * Signed-in members of a trip read and change everything in it.
--   * A copilot chat is readable only by the person who wrote it.
--   * Signed-out visitors (anon) get nothing, except get_shared_trip() for a trip whose view link is on.
-- Policies call is_member(), a security definer function, so a policy on trip_members never checks
-- trip_members through its own policy (no recursion).


-- ============================================================================================
-- Tables
-- ============================================================================================

create table public.trips (
  id              uuid primary key default gen_random_uuid(),
  name            text,                                    -- null: the app shows "Start → Destination"
  start_at        timestamptz,                             -- the Leave field
  daily_limit_min integer not null default 480 check (daily_limit_min between 60 and 840),
  drivers         text[] not null default '{}',
  share_id        uuid not null unique default gen_random_uuid(),  -- the view link's random id
  is_shared       boolean not null default false,          -- view link on or off
  version         bigint not null default 1,               -- goes up on any change to the trip or its stops
  created_by      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table public.trip_members (
  trip_id   uuid not null references public.trips (id) on delete cascade,
  user_id   uuid not null references auth.users (id) on delete cascade,
  email     text,
  joined_at timestamptz not null default now(),
  primary key (trip_id, user_id)                           -- also the index on trip_id
);

create table public.invites (
  id         uuid primary key default gen_random_uuid(),
  trip_id    uuid not null references public.trips (id) on delete cascade,
  email      text not null,
  invited_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.stops (
  id         uuid primary key default gen_random_uuid(),
  trip_id    uuid not null references public.trips (id) on delete cascade,
  position   double precision not null,                    -- order; a moved stop gets a value between its neighbors
  name       text not null,
  label      text,                                         -- "city, ST"
  lat        double precision not null,
  lon        double precision not null,
  type       text not null default 'quick' check (type in ('stay', 'quick')),
  minutes    integer check (minutes >= 0),                 -- a Quick stop's time there
  leave_at   timestamptz,                                  -- a Stay's Leave on
  reached_at timestamptz,
  updated_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.drive_log (
  id         uuid primary key default gen_random_uuid(),
  trip_id    uuid not null references public.trips (id) on delete cascade,
  driver     text,                                         -- null: Park
  at         timestamptz not null default now(),
  lat        double precision,
  lon        double precision,
  created_by uuid default auth.uid() references auth.users (id) on delete set null
);

create table public.activity (
  id      uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  user_id uuid default auth.uid() references auth.users (id) on delete set null,
  text    text not null,
  at      timestamptz not null default now()
);

create table public.copilot_messages (
  id      uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  role    text not null check (role in ('user', 'assistant')),
  content jsonb not null,
  at      timestamptz not null default now()
);


-- ============================================================================================
-- Indexes (trip_members is covered by its primary key, invites by its unique index)
-- ============================================================================================

create unique index invites_trip_email on public.invites (trip_id, lower(email));
create index invites_email on public.invites (lower(email));                 -- accept_invites() at sign-in
create index trip_members_user on public.trip_members (user_id);
create index stops_trip on public.stops (trip_id, position);
create index drive_log_trip on public.drive_log (trip_id, at);
create index activity_trip on public.activity (trip_id, at desc);
create index copilot_messages_trip on public.copilot_messages (trip_id, user_id, at);


-- ============================================================================================
-- Functions and triggers (security definer, owned by postgres, fixed search_path)
-- ============================================================================================

-- Is the signed-in user a member of this trip? Used by every policy.
create function public.is_member(p_trip uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.trip_members m
    where m.trip_id = p_trip and m.user_id = auth.uid()
  );
$$;

-- A new trip's creator becomes its first member. (No one can insert into trip_members directly.)
create function public.add_creator_as_member()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.trip_members (trip_id, user_id, email)
  select new.id, new.created_by, u.email
  from auth.users u
  where u.id = new.created_by;
  return null;
end;
$$;

create trigger trips_add_creator
after insert on public.trips
for each row execute function public.add_creator_as_member();

-- At sign-in: every invite for my email (case-insensitive) becomes a membership, then is deleted.
-- Returns how many invites were accepted.
create function public.accept_invites()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
  v_count integer;
begin
  if auth.uid() is null then
    return 0;
  end if;
  select lower(u.email) into v_email from auth.users u where u.id = auth.uid();
  if v_email is null then
    return 0;
  end if;
  with accepted as (
    delete from public.invites i
    where lower(i.email) = v_email
    returning i.trip_id
  ), joined as (
    insert into public.trip_members (trip_id, user_id, email)
    select distinct a.trip_id, auth.uid(), v_email from accepted a
    on conflict (trip_id, user_id) do nothing
  )
  select count(*) into v_count from accepted;
  return v_count;
end;
$$;

-- The view link: the trip and its stops (by position), only while its view link is on; otherwise null.
-- No member emails, user ids or copilot messages.
create function public.get_shared_trip(p_share_id uuid)
returns json
language sql
stable
security definer
set search_path = public
as $$
  select json_build_object(
    'trip', json_build_object('name', t.name, 'start_at', t.start_at, 'daily_limit_min', t.daily_limit_min),
    'stops', coalesce((
      select json_agg(json_build_object(
        'name', s.name, 'label', s.label, 'lat', s.lat, 'lon', s.lon, 'type', s.type,
        'minutes', s.minutes, 'leave_at', s.leave_at, 'position', s.position
      ) order by s.position)
      from public.stops s
      where s.trip_id = t.id
    ), '[]'::json)
  )
  from public.trips t
  where t.share_id = p_share_id and t.is_shared;
$$;

-- Any change to a trip row: version + 1, updated_at = now. A BEFORE trigger changes the row being written
-- instead of running another UPDATE, so it can't loop.
create function public.trips_touch()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.version := old.version + 1;
  new.updated_at := now();
  return new;
end;
$$;

create trigger trips_touch
before update on public.trips
for each row execute function public.trips_touch();

-- A stop's own updated_at and updated_by on every edit
create function public.stops_touch()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), old.updated_by);
  return new;
end;
$$;

create trigger stops_touch
before update on public.stops
for each row execute function public.stops_touch();

-- Any stop added, changed or removed: touch its trip, which (through trips_touch) bumps version and
-- updated_at once. When a whole trip is deleted its stops go too; the trip is already gone, so this
-- updates nothing.
create function public.bump_trip_version()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then
    update public.trips set updated_at = now() where id = new.trip_id;
  end if;
  if tg_op = 'DELETE' or (tg_op = 'UPDATE' and new.trip_id <> old.trip_id) then
    update public.trips set updated_at = now() where id = old.trip_id;
  end if;
  return null;
end;
$$;

create trigger stops_bump_trip_version
after insert or update or delete on public.stops
for each row execute function public.bump_trip_version();

-- Owned by postgres; callable only where needed. (Supabase grants execute on new functions to anon and
-- authenticated by default, so take it away first.)
alter function public.is_member(uuid) owner to postgres;
alter function public.add_creator_as_member() owner to postgres;
alter function public.accept_invites() owner to postgres;
alter function public.get_shared_trip(uuid) owner to postgres;
alter function public.trips_touch() owner to postgres;
alter function public.stops_touch() owner to postgres;
alter function public.bump_trip_version() owner to postgres;

revoke execute on function public.is_member(uuid) from public, anon, authenticated;
revoke execute on function public.add_creator_as_member() from public, anon, authenticated;
revoke execute on function public.accept_invites() from public, anon, authenticated;
revoke execute on function public.get_shared_trip(uuid) from public, anon, authenticated;
revoke execute on function public.trips_touch() from public, anon, authenticated;
revoke execute on function public.stops_touch() from public, anon, authenticated;
revoke execute on function public.bump_trip_version() from public, anon, authenticated;

grant execute on function public.is_member(uuid) to authenticated;          -- the policies call it
grant execute on function public.accept_invites() to authenticated;
grant execute on function public.get_shared_trip(uuid) to anon, authenticated;


-- ============================================================================================
-- Row Level Security
-- Every policy is "to authenticated": anon has no policy, so it reads and writes nothing.
-- ============================================================================================

alter table public.trips            enable row level security;
alter table public.trip_members     enable row level security;
alter table public.invites          enable row level security;
alter table public.stops            enable row level security;
alter table public.drive_log        enable row level security;
alter table public.activity         enable row level security;
alter table public.copilot_messages enable row level security;

-- And no table privileges for anon at all (Supabase grants them by default; RLS would block anyway)
revoke all on public.trips, public.trip_members, public.invites, public.stops,
              public.drive_log, public.activity, public.copilot_messages from anon;

-- ---------- trips ----------

-- Members see the trips they belong to.
create policy "trips: members read" on public.trips
  for select to authenticated
  using (public.is_member(id));

-- Any signed-in user can create a trip, only as themselves; the trigger makes them its first member.
create policy "trips: signed-in users create their own" on public.trips
  for insert to authenticated
  with check (created_by = (select auth.uid()));

-- Members change everything on the trip (name, settings, view link).
create policy "trips: members update" on public.trips
  for update to authenticated
  using (public.is_member(id))
  with check (public.is_member(id));

-- Members can delete the trip (its stops, log, invites and chats go with it).
create policy "trips: members delete" on public.trips
  for delete to authenticated
  using (public.is_member(id));

-- ---------- trip_members ----------

-- Members see who else is on the trip.
create policy "trip_members: members read" on public.trip_members
  for select to authenticated
  using (public.is_member(trip_id));

-- I can remove only myself (leave the trip). Rows are added only by the trigger and accept_invites().
create policy "trip_members: leave a trip" on public.trip_members
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------- invites ----------

-- Members see the trip's pending invites.
create policy "invites: members read" on public.invites
  for select to authenticated
  using (public.is_member(trip_id));

-- Members invite to their trips, always as themselves.
create policy "invites: members create" on public.invites
  for insert to authenticated
  with check (public.is_member(trip_id) and invited_by = (select auth.uid()));

-- Members cancel invites of their trips.
create policy "invites: members delete" on public.invites
  for delete to authenticated
  using (public.is_member(trip_id));

-- ---------- stops ----------

-- Members read, add, change and remove the trip's stops.
create policy "stops: members do everything" on public.stops
  for all to authenticated
  using (public.is_member(trip_id))
  with check (public.is_member(trip_id));

-- ---------- drive_log ----------

-- Members read, add, fix and delete the trip's driving log entries.
create policy "drive_log: members do everything" on public.drive_log
  for all to authenticated
  using (public.is_member(trip_id))
  with check (public.is_member(trip_id));

-- ---------- activity ----------

-- Members read the trip's activity line.
create policy "activity: members read" on public.activity
  for select to authenticated
  using (public.is_member(trip_id));

-- Members add to it, always as themselves. No one changes or deletes a line.
create policy "activity: members add" on public.activity
  for insert to authenticated
  with check (public.is_member(trip_id) and user_id = (select auth.uid()));

-- ---------- copilot_messages ----------

-- Only my own chat, and only while I'm a member of the trip.
create policy "copilot_messages: own read" on public.copilot_messages
  for select to authenticated
  using (user_id = (select auth.uid()) and public.is_member(trip_id));

-- I add messages only to my own chat on a trip I'm a member of.
create policy "copilot_messages: own create" on public.copilot_messages
  for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_member(trip_id));

-- I can clear only my own chat.
create policy "copilot_messages: own delete" on public.copilot_messages
  for delete to authenticated
  using (user_id = (select auth.uid()) and public.is_member(trip_id));


-- ============================================================================================
-- Realtime: live updates for the open trip (PRD.md → Data)
-- Realtime sends a row change only to signed-in users whose select policy above lets them read that row,
-- so non-members get nothing. A delete carries only the row's id (RLS can't be checked on a row that is gone).
-- ============================================================================================

alter publication supabase_realtime add table public.stops, public.trips, public.activity;


-- ============================================================================================
-- Test queries (commented out). Run one block at a time in the SQL editor.
-- First sign in to the app as two users, A and B, then copy their ids from Authentication → Users
-- and replace USER_A / USER_B below. Each block runs inside a transaction and rolls back.
-- "set local role authenticated" + the jwt claim makes auth.uid() return that user, as in the app.
-- ============================================================================================

-- 1. A creates a trip with a stop and becomes its member.
-- begin;
--   set local role authenticated;
--   select set_config('request.jwt.claims', '{"sub":"USER_A","role":"authenticated"}', true);
--   insert into trips (id, name) values ('11111111-1111-1111-1111-111111111111', 'RLS test');
--   insert into stops (trip_id, position, name, lat, lon) values ('11111111-1111-1111-1111-111111111111', 1, 'Austin', 30.27, -97.74);
--   select count(*) as my_memberships from trip_members where trip_id = '11111111-1111-1111-1111-111111111111';  -- expect 1
--   select version from trips where id = '11111111-1111-1111-1111-111111111111';                                 -- expect 2 (the stop bumped it)
--   insert into copilot_messages (trip_id, role, content) values ('11111111-1111-1111-1111-111111111111', 'user', '{"text":"hi"}');
-- commit;   -- keep it for the next blocks (block 6 deletes it)

-- 2. B is not a member: sees nothing and can change nothing.
-- begin;
--   set local role authenticated;
--   select set_config('request.jwt.claims', '{"sub":"USER_B","role":"authenticated"}', true);
--   select count(*) from trips where id = '11111111-1111-1111-1111-111111111111';            -- expect 0
--   select count(*) from stops where trip_id = '11111111-1111-1111-1111-111111111111';       -- expect 0
--   select count(*) from trip_members where trip_id = '11111111-1111-1111-1111-111111111111'; -- expect 0
--   update trips set name = 'hacked' where id = '11111111-1111-1111-1111-111111111111';      -- expect UPDATE 0
--   delete from stops where trip_id = '11111111-1111-1111-1111-111111111111';                -- expect DELETE 0
-- rollback;

-- 3. B can't add a stop to A's trip, or make itself a member (each line alone: expect an RLS error).
-- begin;
--   set local role authenticated;
--   select set_config('request.jwt.claims', '{"sub":"USER_B","role":"authenticated"}', true);
--   insert into stops (trip_id, position, name, lat, lon) values ('11111111-1111-1111-1111-111111111111', 2, 'X', 0, 0);
-- rollback;
-- begin;
--   set local role authenticated;
--   select set_config('request.jwt.claims', '{"sub":"USER_B","role":"authenticated"}', true);
--   insert into trip_members (trip_id, user_id) values ('11111111-1111-1111-1111-111111111111', 'USER_B');
-- rollback;

-- 4. A invites B's email; B accepts at sign-in and then sees the trip, but not A's copilot chat.
--    Replace B_EMAIL with B's sign-in email.
-- begin;
--   set local role authenticated;
--   select set_config('request.jwt.claims', '{"sub":"USER_A","role":"authenticated"}', true);
--   insert into invites (trip_id, email) values ('11111111-1111-1111-1111-111111111111', 'B_EMAIL');
--   select set_config('request.jwt.claims', '{"sub":"USER_B","role":"authenticated"}', true);
--   select accept_invites();                                                                  -- expect 1
--   select count(*) from stops where trip_id = '11111111-1111-1111-1111-111111111111';        -- expect 1
--   select count(*) from copilot_messages where trip_id = '11111111-1111-1111-1111-111111111111'; -- expect 0 (A's chat)
-- rollback;

-- 5. Signed out (anon): no table access at all; the view link only while it is on.
--   As postgres:  select share_id from trips where id = '11111111-1111-1111-1111-111111111111';  → SHARE_ID
-- begin;
--   set local role anon;
--   select get_shared_trip('SHARE_ID');                         -- expect null (view link off)
--   select count(*) from stops;                                 -- expect: permission denied for table stops
-- rollback;
--   As postgres:  update trips set is_shared = true where id = '11111111-1111-1111-1111-111111111111';
-- begin;
--   set local role anon;
--   select get_shared_trip('SHARE_ID');                         -- expect {"trip": {...}, "stops": [Austin]}
-- rollback;

-- 6. Clean up (as postgres): removes the test trip and everything in it.
-- delete from trips where id = '11111111-1111-1111-1111-111111111111';
