-- ============================================================================
-- LTDIA Hub · ISCTE-Sintra
-- Módulo Comunidade: Chat da Turma + Feed de Novidades (Tabela + RLS + Realtime)
-- ============================================================================

-- 1. CHAT DA TURMA
create table if not exists public.chat_messages (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  author_name text not null,
  body text not null check (char_length(trim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index if not exists idx_chat_messages_created_at
  on public.chat_messages (created_at desc);

alter table public.chat_messages enable row level security;

drop policy if exists "chat_select_authenticated" on public.chat_messages;
create policy "chat_select_authenticated" on public.chat_messages
  for select to authenticated
  using (true);

drop policy if exists "chat_insert_own" on public.chat_messages;
create policy "chat_insert_own" on public.chat_messages
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "chat_delete_own_or_admin" on public.chat_messages;
create policy "chat_delete_own_or_admin" on public.chat_messages
  for delete to authenticated
  using (auth.uid() = user_id or public.is_admin());

-- 2. FEED DE NOVIDADES (ADICOES DE PPT, RESUMOS, TESTES E EXAMES)
create table if not exists public.activity_feed (
  id bigserial primary key,
  user_id uuid references public.profiles(id) on delete set null,
  author_name text not null,
  action_type text not null check (action_type in ('powerpoint', 'resumos', 'testes', 'exame', 'ideia', 'aviso')),
  course_id text,
  course_sigla text,
  section text,
  context_label text,
  summary text not null check (char_length(trim(summary)) between 1 and 280),
  item_count integer not null default 1,
  created_at timestamptz not null default now()
);

create index if not exists idx_activity_feed_created_at
  on public.activity_feed (created_at desc);

alter table public.activity_feed enable row level security;

drop policy if exists "activity_select_authenticated" on public.activity_feed;
create policy "activity_select_authenticated" on public.activity_feed
  for select to authenticated
  using (true);

drop policy if exists "activity_insert_authenticated" on public.activity_feed;
create policy "activity_insert_authenticated" on public.activity_feed
  for insert to authenticated
  with check (auth.uid() = user_id or public.is_admin());

drop policy if exists "activity_delete_own_or_admin" on public.activity_feed;
create policy "activity_delete_own_or_admin" on public.activity_feed
  for delete to authenticated
  using (auth.uid() = user_id or public.is_admin());

-- 3. ATIVAR REALTIME NAS DUAS TABELAS (opcional, seguro se ja existir)
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_messages'
  ) then
    alter publication supabase_realtime add table public.chat_messages;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'activity_feed'
  ) then
    alter publication supabase_realtime add table public.activity_feed;
  end if;
end $$;
