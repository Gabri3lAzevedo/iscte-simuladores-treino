-- ============================================================================
-- LTDIA Hub · ISCTE-Sintra
-- Passo 6 — Pódio de Contribuidores: Ideias de Funcionalidades (+3 pontos)
-- Executar no Supabase SQL Editor (100% idempotente)
-- ============================================================================

-- 1. TABELA DE IDEIAS APROVADAS PELO MODERADOR
create table if not exists public.feature_ideas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  author_name text not null check (char_length(trim(author_name)) between 1 and 60),
  titulo text not null check (char_length(trim(titulo)) between 2 and 160),
  descricao text,
  points integer not null default 3 check (points between 1 and 20),
  awarded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_feature_ideas_created
  on public.feature_ideas (created_at desc);

-- 2. TRIGGER BEFORE INSERT: PREENCHER author_name E awarded_by AUTOMATICAMENTE
create or replace function public.handle_feature_idea_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
begin
  if auth.uid() is not null then
    new.awarded_by := auth.uid();
  end if;

  if new.user_id is not null then
    select p.display_name
      into v_name
      from public.profiles p
     where p.id = new.user_id;
    if v_name is not null and trim(v_name) <> '' then
      new.author_name := trim(v_name);
    end if;
  end if;

  new.points := coalesce(new.points, 3);
  return new;
end;
$$;

drop trigger if exists trg_feature_ideas_before_insert on public.feature_ideas;
create trigger trg_feature_ideas_before_insert
  before insert on public.feature_ideas
  for each row execute function public.handle_feature_idea_before_insert();

-- 3. SINCRONIZAR author_name SE O UTILIZADOR MUDAR O NOME DO PERFIL
create or replace function public.sync_feature_idea_author_name()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.display_name is distinct from old.display_name then
    update public.feature_ideas
       set author_name = new.display_name
     where user_id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_profiles_sync_idea_author on public.profiles;
create trigger trg_profiles_sync_idea_author
  after update of display_name on public.profiles
  for each row execute function public.sync_feature_idea_author_name();

-- 4. POLÍTICAS RLS (TODA A TURMA VÊ O PÓDIO; SÓ MOD ATRIBUI/EDITA/REMOVE IDEIAS)
alter table public.feature_ideas enable row level security;

drop policy if exists "feature_ideas_select_auth" on public.feature_ideas;
create policy "feature_ideas_select_auth" on public.feature_ideas
  for select to authenticated
  using (true);

drop policy if exists "feature_ideas_insert_admin" on public.feature_ideas;
create policy "feature_ideas_insert_admin" on public.feature_ideas
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "feature_ideas_update_admin" on public.feature_ideas;
create policy "feature_ideas_update_admin" on public.feature_ideas
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "feature_ideas_delete_admin" on public.feature_ideas;
create policy "feature_ideas_delete_admin" on public.feature_ideas
  for delete to authenticated
  using (public.is_admin());

-- 5. PERMISSÕES EXPLÍCITAS E RECARREGAMENTO IMEDIATO DO SCHEMA CACHE (POSTGREST)
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.feature_ideas to authenticated;
notify pgrst, 'reload schema';
