create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  cat_name text not null default 'King Cat',
  coins integer not null default 0 check (coins >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.sessions (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  task text not null,
  allowed_apps text[] not null default '{}',
  planned_minutes int not null check (planned_minutes in (25, 45, 60)),
  focused_minutes int not null default 0 check (focused_minutes >= 0 and focused_minutes <= planned_minutes),
  started_at timestamptz not null,
  ended_at timestamptz,
  coins_earned int not null default 0 check (coins_earned >= 0),
  coins_lost int not null default 0 check (coins_lost >= 0),
  unique (id, user_id)
);

alter table public.sessions add column if not exists focused_seconds int
  check (focused_seconds >= 0 and focused_seconds <= planned_minutes * 60);

create table if not exists public.distractions (
  id uuid primary key,
  session_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  left_at timestamptz not null,
  returned_at timestamptz not null,
  seconds_away int not null check (seconds_away >= 10),
  app_label text not null,
  counted boolean not null,
  foreign key (session_id, user_id) references public.sessions(id, user_id) on delete cascade
);

create table if not exists public.buildings (
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('Tent', 'Cottage', 'Manor', 'Palace', 'Castle')),
  unlocked_at timestamptz not null default now(),
  primary key (user_id, kind)
);

do $$
declare
  item text;
  owner_column text;
begin
  foreach item in array array['profiles','sessions','distractions','buildings'] loop
    owner_column := case when item = 'profiles' then 'id' else 'user_id' end;
    execute format('alter table public.%I enable row level security', item);
    execute format('revoke all on public.%I from anon', item);
    execute format('grant select, insert, update on public.%I to authenticated', item);
    execute format('drop policy if exists owner_access on public.%I', item);
    execute format(
      'create policy owner_access on public.%I for all to authenticated using ((select auth.uid()) = %I) with check ((select auth.uid()) = %I)',
      item, owner_column, owner_column
    );
  end loop;
end $$;
