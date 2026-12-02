-- ============================================================================
-- LTDIA Hub · ISCTE-Sintra
-- Fase 6 (v2.5) — Extras de Estudo (Útil 👍 nos Materiais + Respostas & Reações no Chat)
-- Executar uma vez no Supabase SQL Editor (100% idempotente)
-- ============================================================================

-- 1. VOTOS "ÚTIL 👍" NOS MATERIAIS (RESUMOS E POWERPOINTS)
create table if not exists public.material_votes (
  material_id uuid not null references public.materials(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (material_id, user_id)
);

create index if not exists idx_material_votes_material
  on public.material_votes (material_id);

alter table public.material_votes enable row level security;

drop policy if exists "material_votes_select_auth" on public.material_votes;
create policy "material_votes_select_auth" on public.material_votes
  for select to authenticated
  using (true);

drop policy if exists "material_votes_insert_own" on public.material_votes;
create policy "material_votes_insert_own" on public.material_votes
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "material_votes_delete_own" on public.material_votes;
create policy "material_votes_delete_own" on public.material_votes
  for delete to authenticated
  using (auth.uid() = user_id);

-- 2. RESPOSTAS (REPLY) NO CHAT DA TURMA
alter table public.chat_messages
  add column if not exists reply_to_id bigint references public.chat_messages(id) on delete set null;

alter table public.chat_messages
  add column if not exists reply_author text;

alter table public.chat_messages
  add column if not exists reply_excerpt text;

-- 3. REAÇÕES (EMOJIS) NAS MENSAGENS DO CHAT
create table if not exists public.chat_reactions (
  message_id bigint not null references public.chat_messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check (emoji in ('👍', '🔥', '😂', '❤️', '👏', '🤯')),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);

create index if not exists idx_chat_reactions_message
  on public.chat_reactions (message_id);

alter table public.chat_reactions enable row level security;

drop policy if exists "chat_reactions_select_auth" on public.chat_reactions;
create policy "chat_reactions_select_auth" on public.chat_reactions
  for select to authenticated
  using (true);

drop policy if exists "chat_reactions_insert_own" on public.chat_reactions;
create policy "chat_reactions_insert_own" on public.chat_reactions
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "chat_reactions_delete_own" on public.chat_reactions;
create policy "chat_reactions_delete_own" on public.chat_reactions
  for delete to authenticated
  using (auth.uid() = user_id);

-- 4. ATIVAR REALTIME EM chat_reactions (seguro se já existir)
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_reactions'
  ) then
    alter publication supabase_realtime add table public.chat_reactions;
  end if;
end $$;
