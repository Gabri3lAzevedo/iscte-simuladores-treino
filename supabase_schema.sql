-- ============================================================================
-- Simuladores LTDIA · ISCTE-Sintra
-- Schema PostgreSQL + Autenticação Estilo Netflix + RLS + Moderação (Supabase)
-- ============================================================================

-- 1. TABELA DE PERFIS
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null check (username ~ '^[a-z0-9._-]{2,30}$'),
  display_name text not null check (char_length(trim(display_name)) between 2 and 40),
  avatar_bg text not null default '#2563eb',
  avatar_emoji text not null default '🎓',
  avatar_img text check (avatar_img is null or char_length(avatar_img) <= 45000),
  role text not null default 'student' check (role in ('student', 'admin')),
  created_at timestamptz not null default now()
);

-- 2. TABELA DE TENTATIVAS DOS SIMULADORES
create table if not exists public.attempts (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  simulator_id text not null,
  course_id text not null,
  teste text not null,
  storage_key text not null,
  fingerprint text not null,
  certas integer,
  total integer,
  pct integer not null check (pct between 0 and 100),
  tempo_seg integer,
  raw_attempt jsonb not null,
  completed_at timestamptz not null default now(),
  unique (user_id, simulator_id, fingerprint)
);

create index if not exists idx_attempts_user_sim on public.attempts (user_id, simulator_id);
create index if not exists idx_attempts_completed_at on public.attempts (completed_at desc);

-- 3. TABELA DE ESTADO DO UTILIZADOR (FAVORITOS, TEMA, ÚLTIMO SIMULADOR)
create table if not exists public.user_state (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  favorites jsonb not null default '[]'::jsonb,
  last_opened jsonb,
  dark_mode boolean not null default true,
  view_mode text not null default 'grid' check (view_mode in ('grid', 'list')),
  updated_at timestamptz not null default now()
);

-- 4. FUNÇÃO AUXILIAR DE ADMIN (SEM RECURSÃO DE RLS)
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

-- 5. RPC PÚBLICA PARA O ECRÃ DE PERFIS ESTILO NETFLIX (NÃO EXPÕE ROLE, ID NEM NOTAS)
create or replace function public.get_public_profiles()
returns table (
  username text,
  display_name text,
  avatar_bg text,
  avatar_emoji text,
  avatar_img text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.username,
    p.display_name,
    p.avatar_bg,
    p.avatar_emoji,
    p.avatar_img
  from public.profiles p
  order by p.created_at asc;
$$;

grant execute on function public.get_public_profiles() to anon, authenticated;

-- 6. TRIGGER DE CRIAÇÃO AUTOMÁTICA DE PERFIL NO REGISTO (SEMPRE ROLE = 'student')
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_username text;
  v_display text;
  v_bg text;
  v_emoji text;
  v_img text;
begin
  v_username := lower(trim(coalesce(
    new.raw_user_meta_data ->> 'username',
    split_part(new.email, '@', 1)
  )));
  v_display := trim(coalesce(
    nullif(new.raw_user_meta_data ->> 'display_name', ''),
    v_username
  ));
  v_bg := coalesce(nullif(new.raw_user_meta_data ->> 'avatar_bg', ''), '#2563eb');
  v_emoji := coalesce(nullif(new.raw_user_meta_data ->> 'avatar_emoji', ''), '🎓');
  v_img := nullif(new.raw_user_meta_data ->> 'avatar_img', '');

  insert into public.profiles (id, username, display_name, avatar_bg, avatar_emoji, avatar_img, role)
  values (new.id, v_username, v_display, v_bg, v_emoji, v_img, 'student');

  insert into public.user_state (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 7. ATIVAR ROW LEVEL SECURITY (RLS)
alter table public.profiles enable row level security;
alter table public.attempts enable row level security;
alter table public.user_state enable row level security;

-- Políticas: profiles
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin" on public.profiles
  for select to authenticated
  using (auth.uid() = id or public.is_admin());

drop policy if exists "profiles_update_own_or_admin" on public.profiles;
create policy "profiles_update_own_or_admin" on public.profiles
  for update to authenticated
  using (auth.uid() = id or public.is_admin())
  with check ((auth.uid() = id and role = 'student') or public.is_admin());

drop policy if exists "profiles_delete_admin_only" on public.profiles;
create policy "profiles_delete_admin_only" on public.profiles
  for delete to authenticated
  using (public.is_admin());

-- Políticas: attempts
drop policy if exists "attempts_select_own_or_admin" on public.attempts;
create policy "attempts_select_own_or_admin" on public.attempts
  for select to authenticated
  using (auth.uid() = user_id or public.is_admin());

drop policy if exists "attempts_insert_own" on public.attempts;
create policy "attempts_insert_own" on public.attempts
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "attempts_update_own" on public.attempts;
create policy "attempts_update_own" on public.attempts
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "attempts_delete_own_or_admin" on public.attempts;
create policy "attempts_delete_own_or_admin" on public.attempts
  for delete to authenticated
  using (auth.uid() = user_id or public.is_admin());

-- Políticas: user_state
drop policy if exists "user_state_select_own_or_admin" on public.user_state;
create policy "user_state_select_own_or_admin" on public.user_state
  for select to authenticated
  using (auth.uid() = user_id or public.is_admin());

drop policy if exists "user_state_insert_own" on public.user_state;
create policy "user_state_insert_own" on public.user_state
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "user_state_update_own" on public.user_state;
create policy "user_state_update_own" on public.user_state
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
