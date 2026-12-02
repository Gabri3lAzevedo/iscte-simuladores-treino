-- ============================================================================
-- LTDIA Hub · ISCTE-Sintra
-- Fase 5 (v2.4) — Segurança (Triggers Chat/Novidades + CHECK Avatares) & Prefs na Nuvem
-- Executar uma vez no Supabase SQL Editor (100% idempotente)
-- ============================================================================

-- 1. PREFERÊNCIAS NA NUVEM (SINCRONIZAÇÃO ENTRE PC E PWA MOBILE)
alter table public.user_state
  add column if not exists prefs jsonb;

-- 2. SANITIZAÇÃO E CONSTRAINTS DE AVATARES EM public.profiles (IMPEDE CSS INJECTION)
update public.profiles
   set avatar_bg = '#2563eb'
 where avatar_bg is null
    or avatar_bg !~ '^#[0-9A-Fa-f]{6}$';

update public.profiles
   set avatar_img = null
 where avatar_img is not null
   and avatar_img !~ '^data:image/(jpeg|jpg|png|webp|gif);base64,';

alter table public.profiles
  drop constraint if exists profiles_avatar_bg_hex_chk;
alter table public.profiles
  add constraint profiles_avatar_bg_hex_chk
  check (avatar_bg ~ '^#[0-9A-Fa-f]{6}$');

alter table public.profiles
  drop constraint if exists profiles_avatar_img_data_chk;
alter table public.profiles
  add constraint profiles_avatar_img_data_chk
  check (avatar_img is null or avatar_img ~ '^data:image/(jpeg|jpg|png|webp|gif);base64,');

-- 3. TRIGGER BEFORE INSERT EM public.chat_messages (IMPEDE FALSIFICAR AUTOR VIA API)
create or replace function public.handle_chat_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_name text;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Sessão autenticada obrigatória para enviar mensagens.';
  end if;

  new.user_id := v_uid;

  select p.display_name
    into v_name
    from public.profiles p
   where p.id = v_uid;

  new.author_name := coalesce(nullif(trim(v_name), ''), 'Estudante');
  return new;
end;
$$;

drop trigger if exists trg_chat_before_insert on public.chat_messages;
create trigger trg_chat_before_insert
  before insert on public.chat_messages
  for each row execute function public.handle_chat_before_insert();

-- 4. TRIGGER BEFORE INSERT EM public.activity_feed (IMPEDE FALSIFICAR AUTOR OU AVISOS MOD)
create or replace function public.handle_activity_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_is_admin boolean;
  v_target_uid uuid;
  v_name text;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Sessão autenticada obrigatória para registar novidades.';
  end if;

  v_is_admin := public.is_admin();

  if not v_is_admin then
    if new.action_type in ('aviso', 'ideia') then
      raise exception 'Apenas o moderador pode publicar avisos ou atribuir ideias.';
    end if;
    new.user_id := v_uid;
  else
    new.user_id := coalesce(new.user_id, v_uid);
  end if;

  v_target_uid := new.user_id;
  if v_target_uid is not null then
    select p.display_name
      into v_name
      from public.profiles p
     where p.id = v_target_uid;
  end if;

  new.author_name := coalesce(nullif(trim(v_name), ''), nullif(trim(new.author_name), ''), 'Estudante');
  return new;
end;
$$;

drop trigger if exists trg_activity_before_insert on public.activity_feed;
create trigger trg_activity_before_insert
  before insert on public.activity_feed
  for each row execute function public.handle_activity_before_insert();

-- 5. SINCRONIZAR author_name NO CHAT E NOVIDADES SE UM ALUNO MUDAR O NOME VISÍVEL
-- (Evita que mensagens antigas percam a foto de perfil quando alguém edita o nome)
create or replace function public.sync_community_author_name()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.display_name is distinct from old.display_name then
    update public.chat_messages
       set author_name = new.display_name
     where user_id = new.id;

    update public.activity_feed
       set author_name = new.display_name
     where user_id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_profiles_sync_community_author on public.profiles;
create trigger trg_profiles_sync_community_author
  after update of display_name on public.profiles
  for each row execute function public.sync_community_author_name();
