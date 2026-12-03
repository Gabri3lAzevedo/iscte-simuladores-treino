-- ============================================================================
-- LTDIA Hub · ISCTE-Sintra
-- Fase 7 (v2.7) — Chat: Mensagens Fixadas (Pin pelo MOD) & Edição das Próprias Mensagens
-- Executar uma vez no Supabase SQL Editor (100% idempotente)
-- ============================================================================

-- 1. COLUNAS DE PIN E EDIÇÃO EM public.chat_messages
alter table public.chat_messages
  add column if not exists is_pinned boolean not null default false;

alter table public.chat_messages
  add column if not exists edited_at timestamptz;

create index if not exists idx_chat_messages_pinned
  on public.chat_messages (is_pinned)
  where is_pinned = true;

-- 2. POLICY DE UPDATE (AUTOR PODE EDITAR A PRÓPRIA MENSAGEM; MOD PODE FIXAR/DESAFIXAR)
drop policy if exists "chat_update_own_or_admin" on public.chat_messages;
create policy "chat_update_own_or_admin" on public.chat_messages
  for update to authenticated
  using (auth.uid() = user_id or public.is_admin())
  with check (auth.uid() = user_id or public.is_admin());

-- 3. TRIGGER BEFORE UPDATE: PROTEGE METADADOS, RESTRINGE PIN AO MOD E ATUALIZA edited_at
create or replace function public.handle_chat_before_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_is_admin boolean;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Sessão autenticada obrigatória para atualizar mensagens.';
  end if;

  v_is_admin := public.is_admin();

  -- Metadados imutáveis
  new.id := old.id;
  new.user_id := old.user_id;
  new.author_name := old.author_name;
  new.created_at := old.created_at;
  new.reply_to_id := old.reply_to_id;
  new.reply_author := old.reply_author;
  new.reply_excerpt := old.reply_excerpt;

  -- Apenas o moderador pode alterar is_pinned
  if not v_is_admin then
    new.is_pinned := old.is_pinned;
  end if;

  -- Apenas o próprio autor pode editar o corpo da mensagem
  if new.body is distinct from old.body then
    if v_uid <> old.user_id then
      raise exception 'Apenas o autor pode editar o texto da própria mensagem.';
    end if;
    new.edited_at := now();
  else
    new.edited_at := old.edited_at;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_chat_before_update on public.chat_messages;
create trigger trg_chat_before_update
  before update on public.chat_messages
  for each row execute function public.handle_chat_before_update();
