-- Execute this file in the Supabase SQL Editor to create the PraiseApp data model.
-- Authentication is provided by Supabase Auth. All member-owned rows use RLS.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Cantor(a)',
  avatar_url text,
  role text not null default 'member' check (role in ('member', 'admin')),
  created_at timestamptz not null default now()
);

alter table public.profiles add column if not exists role text not null default 'member';
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_role_check' and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_role_check check (role in ('member', 'admin'));
  end if;
end;
$$;

create table if not exists public.training_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  training_type text not null check (char_length(training_type) between 1 and 80),
  duration_minutes integer not null check (duration_minutes between 1 and 300),
  points integer not null default 5 check (points >= 0),
  photo_url text,
  created_at timestamptz not null default now()
);

create index if not exists training_sessions_user_created_idx
  on public.training_sessions (user_id, created_at desc);

-- Personal training routines and the detailed history of each guided session.
create table if not exists public.training_routines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  description text not null default '' check (char_length(description) <= 600),
  goal text not null check (char_length(goal) between 1 and 60),
  estimated_duration_minutes integer not null check (estimated_duration_minutes between 1 and 300),
  frequency_days smallint[] not null default '{}',
  difficulty text not null default 'Iniciante' check (difficulty in ('Iniciante', 'Intermediário', 'Avançado')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint training_routines_frequency_days_check check (
    cardinality(frequency_days) <= 7
    and array_position(frequency_days, null) is null
    and frequency_days <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]
  )
);

create index if not exists training_routines_user_created_idx
  on public.training_routines (user_id, created_at desc);

create table if not exists public.routine_exercises (
  id uuid primary key default gen_random_uuid(),
  routine_id uuid not null references public.training_routines(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 100),
  instructions text not null default '' check (char_length(instructions) <= 500),
  estimated_minutes integer not null default 1 check (estimated_minutes between 1 and 300),
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now()
);

create index if not exists routine_exercises_routine_position_idx
  on public.routine_exercises (routine_id, position);

create table if not exists public.routine_training_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  routine_id uuid references public.training_routines(id) on delete set null,
  routine_name text not null check (char_length(routine_name) between 1 and 100),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  actual_duration_minutes integer check (actual_duration_minutes between 1 and 300),
  exercises_completed integer not null default 0 check (exercises_completed >= 0),
  exercises_total integer not null default 0 check (exercises_total >= 0),
  completed_exercise_ids text[] not null default '{}',
  status text not null default 'in_progress' check (status in ('in_progress', 'completed', 'cancelled')),
  created_at timestamptz not null default now()
);

create index if not exists routine_training_sessions_user_started_idx
  on public.routine_training_sessions (user_id, started_at desc);

-- Save routine details and its ordered exercises as one transaction.
create or replace function public.save_training_routine(
  p_id uuid,
  p_name text,
  p_description text,
  p_goal text,
  p_estimated_duration_minutes integer,
  p_frequency_days smallint[],
  p_difficulty text,
  p_is_active boolean,
  p_exercises jsonb
)
returns uuid
language plpgsql
set search_path = public
as $$
declare
  routine_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication is required';
  end if;
  if jsonb_typeof(coalesce(p_exercises, '[]'::jsonb)) <> 'array' then
    raise exception 'Exercises must be an array';
  end if;
  if jsonb_array_length(coalesce(p_exercises, '[]'::jsonb)) < 1 then
    raise exception 'A routine must have at least one exercise';
  end if;

  if p_id is null then
    insert into public.training_routines (
      user_id, name, description, goal, estimated_duration_minutes,
      frequency_days, difficulty, is_active
    ) values (
      auth.uid(), trim(p_name), coalesce(trim(p_description), ''), trim(p_goal),
      p_estimated_duration_minutes, coalesce(p_frequency_days, '{}'::smallint[]),
      p_difficulty, coalesce(p_is_active, true)
    ) returning id into routine_id;
  else
    update public.training_routines
    set name = trim(p_name),
        description = coalesce(trim(p_description), ''),
        goal = trim(p_goal),
        estimated_duration_minutes = p_estimated_duration_minutes,
        frequency_days = coalesce(p_frequency_days, '{}'::smallint[]),
        difficulty = p_difficulty,
        is_active = coalesce(p_is_active, true),
        updated_at = now()
    where id = p_id and user_id = auth.uid()
    returning id into routine_id;
    if routine_id is null then
      raise exception 'Routine was not found or is not owned by the current user';
    end if;
    delete from public.routine_exercises where routine_exercises.routine_id = p_id;
  end if;

  insert into public.routine_exercises (routine_id, title, instructions, estimated_minutes, position)
  select routine_id,
         trim(exercise.title),
         coalesce(trim(exercise.instructions), ''),
         exercise.estimated_minutes,
         exercise.position
  from jsonb_to_recordset(coalesce(p_exercises, '[]'::jsonb)) as exercise(
    title text,
    instructions text,
    estimated_minutes integer,
    position integer
  );

  return routine_id;
end;
$$;

create table if not exists public.cover_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 100),
  video_url text not null check (char_length(video_url) <= 2048),
  created_at timestamptz not null default now()
);

create index if not exists cover_posts_created_idx
  on public.cover_posts (created_at desc);

create table if not exists public.cover_likes (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.cover_posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (post_id, user_id)
);

create table if not exists public.cover_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.cover_posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 280),
  created_at timestamptz not null default now()
);

create index if not exists cover_comments_post_created_idx
  on public.cover_comments (post_id, created_at);

-- Keep a public display name for community posts without exposing auth.users.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, role)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(new.email, '@', 1), 'Cantor(a)'),
    'member'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_praiseapp on auth.users;
create trigger on_auth_user_created_praiseapp
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

insert into public.profiles (id, display_name)
select
  id,
  coalesce(nullif(trim(raw_user_meta_data ->> 'display_name'), ''), split_part(email, '@', 1), 'Cantor(a)')
from auth.users
on conflict (id) do nothing;

alter table public.profiles enable row level security;
alter table public.training_sessions enable row level security;
alter table public.training_routines enable row level security;
alter table public.routine_exercises enable row level security;
alter table public.routine_training_sessions enable row level security;
alter table public.cover_posts enable row level security;
alter table public.cover_likes enable row level security;
alter table public.cover_comments enable row level security;

drop policy if exists "Profiles are visible to the community" on public.profiles;
create policy "Profiles are visible to the community"
  on public.profiles for select to anon, authenticated using (true);

drop policy if exists "Members can update their profile" on public.profiles;
create policy "Members can update their profile"
  on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "Members can read their training sessions" on public.training_sessions;
create policy "Members can read their training sessions"
  on public.training_sessions for select to authenticated using (user_id = auth.uid());

drop policy if exists "Members can add their training sessions" on public.training_sessions;
create policy "Members can add their training sessions"
  on public.training_sessions for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "Members can remove their training sessions" on public.training_sessions;
create policy "Members can remove their training sessions"
  on public.training_sessions for delete to authenticated using (user_id = auth.uid());

drop policy if exists "Members can manage their training routines" on public.training_routines;
create policy "Members can manage their training routines"
  on public.training_routines for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "Members can manage exercises in their routines" on public.routine_exercises;
create policy "Members can manage exercises in their routines"
  on public.routine_exercises for all to authenticated
  using (exists (
    select 1 from public.training_routines routine
    where routine.id = routine_exercises.routine_id and routine.user_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.training_routines routine
    where routine.id = routine_exercises.routine_id and routine.user_id = auth.uid()
  ));

drop policy if exists "Members can manage their routine training history" on public.routine_training_sessions;
create policy "Members can manage their routine training history"
  on public.routine_training_sessions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "Covers are visible to the community" on public.cover_posts;
create policy "Covers are visible to the community"
  on public.cover_posts for select to anon, authenticated using (true);

drop policy if exists "Members can publish covers" on public.cover_posts;
create policy "Members can publish covers"
  on public.cover_posts for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "Members can remove their covers" on public.cover_posts;
create policy "Members can remove their covers"
  on public.cover_posts for delete to authenticated using (user_id = auth.uid());

drop policy if exists "Cover likes are visible to the community" on public.cover_likes;
create policy "Cover likes are visible to the community"
  on public.cover_likes for select to anon, authenticated using (true);

drop policy if exists "Members can like as themselves" on public.cover_likes;
create policy "Members can like as themselves"
  on public.cover_likes for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "Members can remove their likes" on public.cover_likes;
create policy "Members can remove their likes"
  on public.cover_likes for delete to authenticated using (user_id = auth.uid());

drop policy if exists "Cover comments are visible to the community" on public.cover_comments;
create policy "Cover comments are visible to the community"
  on public.cover_comments for select to anon, authenticated using (true);

drop policy if exists "Members can comment as themselves" on public.cover_comments;
create policy "Members can comment as themselves"
  on public.cover_comments for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "Members can remove their comments" on public.cover_comments;
create policy "Members can remove their comments"
  on public.cover_comments for delete to authenticated using (user_id = auth.uid());

grant select on public.profiles, public.cover_posts, public.cover_likes, public.cover_comments to anon, authenticated;
revoke update on public.profiles from authenticated;
grant update (display_name, avatar_url) on public.profiles to authenticated;
grant select, insert, delete on public.training_sessions to authenticated;
grant select, insert, update, delete on public.training_routines, public.routine_exercises, public.routine_training_sessions to authenticated;
revoke all on function public.save_training_routine(uuid, text, text, text, integer, smallint[], text, boolean, jsonb) from public, anon;
grant execute on function public.save_training_routine(uuid, text, text, text, integer, smallint[], text, boolean, jsonb) to authenticated;
grant select, insert, delete on public.cover_posts, public.cover_likes, public.cover_comments to authenticated;
grant all on public.profiles, public.training_sessions, public.cover_posts, public.cover_likes, public.cover_comments to service_role;
grant all on public.training_routines, public.routine_exercises, public.routine_training_sessions to service_role;

-- Expose only public display names and aggregate points for the authenticated leaderboard.
create or replace function public.public_leaderboard()
returns table (rank_position bigint, user_id uuid, display_name text, total_points bigint)
language sql
stable
security definer
set search_path = ''
as $$
  with user_totals as (
    select
      profiles.id,
      profiles.display_name,
      coalesce(sum(training_sessions.points), 0)::bigint as total_points
    from public.profiles as profiles
    left join public.training_sessions as training_sessions on training_sessions.user_id = profiles.id
    group by profiles.id, profiles.display_name
  )
  select
    row_number() over (order by user_totals.total_points desc, lower(user_totals.display_name), user_totals.id),
    user_totals.id,
    user_totals.display_name,
    user_totals.total_points
  from user_totals
  order by user_totals.total_points desc, lower(user_totals.display_name), user_totals.id;
$$;

revoke all on function public.public_leaderboard() from public, anon;
grant execute on function public.public_leaderboard() to authenticated;

-- Called only by the admin-users Edge Function using the service role key.
create or replace function public.admin_training_counts()
returns table (user_id uuid, training_count bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select sessions.user_id, count(*)::bigint
  from public.training_sessions as sessions
  group by sessions.user_id;
$$;

revoke all on function public.admin_training_counts() from public, anon, authenticated;
grant execute on function public.admin_training_counts() to service_role;

-- The app uploads optional training photos to this private bucket.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('training-photos', 'training-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Training photos are public" on storage.objects;
drop policy if exists "Members can read their training photos" on storage.objects;
create policy "Members can read their training photos"
  on storage.objects for select to authenticated
  using (bucket_id = 'training-photos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Members can upload their training photos" on storage.objects;
create policy "Members can upload their training photos"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'training-photos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Members can update their training photos" on storage.objects;
create policy "Members can update their training photos"
  on storage.objects for update to authenticated
  using (bucket_id = 'training-photos' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'training-photos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Members can remove their training photos" on storage.objects;
create policy "Members can remove their training photos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'training-photos' and (storage.foldername(name))[1] = auth.uid()::text);
