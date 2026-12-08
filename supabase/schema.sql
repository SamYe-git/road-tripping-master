create table public.trips (
  id              uuid primary key default gen_random_uuid(),
  name            text,
  start_at        timestamptz,
  daily_limit_min integer not null default 480 check (daily_limit_min between 60 and 840),
  drivers         text[] not null default '{}',
  share_id        uuid not null unique default gen_random_uuid(),
  is_shared       boolean not null default false,
  version         bigint not null default 1,
  created_by      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table public.trip_members (
  trip_id   uuid not null references public.trips (id) on delete cascade,
  user_id   uuid not null references auth.users (id) on delete cascade,
  email     text,
  joined_at timestamptz not null default now(),
  primary key (trip_id, user_id)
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
  position   double precision not null,
  name       text not null,
  label      text,
  lat        double precision not null,
  lon        double precision not null,
  type       text not null default 'quick' check (type in ('stay', 'quick')),
  minutes    integer check (minutes >= 0),
  leave_at   timestamptz,
  reached_at timestamptz,
  updated_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.drive_log (
  id         uuid primary key default gen_random_uuid(),
  trip_id    uuid not null references public.trips (id) on delete cascade,
  driver     text,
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

create unique index invites_trip_email on public.invites (trip_id, lower(email));
create index invites_email on public.invites (lower(email));
create index trip_members_user on public.trip_members (user_id);
create index stops_trip on public.stops (trip_id, position);
create index drive_log_trip on public.drive_log (trip_id, at);
create index activity_trip on public.activity (trip_id, at desc);
create index copilot_messages_trip on public.copilot_messages (trip_id, user_id, at);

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

grant execute on function public.is_member(uuid) to authenticated;
grant execute on function public.accept_invites() to authenticated;
grant execute on function public.get_shared_trip(uuid) to anon, authenticated;

alter table public.trips            enable row level security;
alter table public.trip_members     enable row level security;
alter table public.invites          enable row level security;
alter table public.stops            enable row level security;
alter table public.drive_log        enable row level security;
alter table public.activity         enable row level security;
alter table public.copilot_messages enable row level security;

revoke all on public.trips, public.trip_members, public.invites, public.stops,
              public.drive_log, public.activity, public.copilot_messages from anon;

create policy "trips: members read" on public.trips
  for select to authenticated
  using (public.is_member(id));

create policy "trips: signed-in users create their own" on public.trips
  for insert to authenticated
  with check (created_by = (select auth.uid()));

create policy "trips: members update" on public.trips
  for update to authenticated
  using (public.is_member(id))
  with check (public.is_member(id));

create policy "trips: members delete" on public.trips
  for delete to authenticated
  using (public.is_member(id));

create policy "trip_members: members read" on public.trip_members
  for select to authenticated
  using (public.is_member(trip_id));

create policy "trip_members: leave a trip" on public.trip_members
  for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "invites: members read" on public.invites
  for select to authenticated
  using (public.is_member(trip_id));

create policy "invites: members create" on public.invites
  for insert to authenticated
  with check (public.is_member(trip_id) and invited_by = (select auth.uid()));

create policy "invites: members delete" on public.invites
  for delete to authenticated
  using (public.is_member(trip_id));

create policy "stops: members do everything" on public.stops
  for all to authenticated
  using (public.is_member(trip_id))
  with check (public.is_member(trip_id));

create policy "drive_log: members do everything" on public.drive_log
  for all to authenticated
  using (public.is_member(trip_id))
  with check (public.is_member(trip_id));

create policy "activity: members read" on public.activity
  for select to authenticated
  using (public.is_member(trip_id));

create policy "activity: members add" on public.activity
  for insert to authenticated
  with check (public.is_member(trip_id) and user_id = (select auth.uid()));

create policy "copilot_messages: own read" on public.copilot_messages
  for select to authenticated
  using (user_id = (select auth.uid()) and public.is_member(trip_id));

create policy "copilot_messages: own create" on public.copilot_messages
  for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_member(trip_id));

create policy "copilot_messages: own delete" on public.copilot_messages
  for delete to authenticated
  using (user_id = (select auth.uid()) and public.is_member(trip_id));
