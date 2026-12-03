-- ============================================================================
-- LTDIA Hub · ISCTE-Sintra
-- Fase 9 (v3.3) — Avisos Amarelos ("Precisa de ajuda") nas Cadeiras (Geridos pelo MOD)
-- Executar uma vez no Supabase SQL Editor (100% idempotente)
-- ============================================================================

create table if not exists public.course_notices (
  course_id text primary key,
  message text not null default 'Precisa de ajuda' check (char_length(trim(message)) between 1 and 40),
  active boolean not null default true,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.course_notices enable row level security;

drop policy if exists "course_notices_select_auth" on public.course_notices;
create policy "course_notices_select_auth" on public.course_notices
  for select to authenticated
  using (true);

drop policy if exists "course_notices_admin_insert" on public.course_notices;
create policy "course_notices_admin_insert" on public.course_notices
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "course_notices_admin_update" on public.course_notices;
create policy "course_notices_admin_update" on public.course_notices
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "course_notices_admin_delete" on public.course_notices;
create policy "course_notices_admin_delete" on public.course_notices
  for delete to authenticated
  using (public.is_admin());
