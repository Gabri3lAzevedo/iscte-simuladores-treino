-- ============================================================================
-- LTDIA Hub · ISCTE-Sintra
-- Passo 3 (Fase 3A) — PowerPoints e Resumos Colaborativos (Tabela + Storage + RLS)
-- Executar no Supabase SQL Editor (100% idempotente)
-- ============================================================================

-- 1. ADICIONAR COLUNA author_name E PREENCHER REGISTOS EXISTENTES
alter table public.materials
  add column if not exists author_name text;

update public.materials m
set author_name = p.display_name
from public.profiles p
where m.uploaded_by = p.id
  and (m.author_name is null or trim(m.author_name) = '');

update public.materials
set author_name = 'Gabriel'
where author_name is null or trim(author_name) = '';

-- 2. TRIGGER BEFORE INSERT: FORÇAR AUTORIA REAL A PARTIR DO JWT (SEM FALSIFICAÇÃO)
create or replace function public.handle_material_before_insert()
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

  if v_uid is not null then
    new.uploaded_by := v_uid;
  end if;

  if new.uploaded_by is not null then
    select p.display_name
      into v_name
      from public.profiles p
     where p.id = new.uploaded_by;
  end if;

  new.author_name := coalesce(nullif(trim(v_name), ''), nullif(trim(new.author_name), ''), 'Estudante');
  return new;
end;
$$;

drop trigger if exists trg_materials_before_insert on public.materials;
create trigger trg_materials_before_insert
  before insert on public.materials
  for each row execute function public.handle_material_before_insert();

-- 3. TRIGGER BEFORE UPDATE: ALUNOS SÓ PODEM EDITAR titulo E grupo DOS SEUS FICHEIROS
create or replace function public.handle_material_before_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    new.course_id := old.course_id;
    new.section := old.section;
    new.filename := old.filename;
    new.file_ext := old.file_ext;
    new.mime_type := old.mime_type;
    new.size_bytes := old.size_bytes;
    new.storage_path := old.storage_path;
    new.uploaded_by := old.uploaded_by;
    new.author_name := old.author_name;
    new.created_at := old.created_at;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_materials_before_update on public.materials;
create trigger trg_materials_before_update
  before update on public.materials
  for each row execute function public.handle_material_before_update();

-- 4. TRIGGER EM public.profiles: SINCRONIZAR author_name SE O ALUNO MUDAR DE NOME
create or replace function public.sync_material_author_name()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.display_name is distinct from old.display_name then
    update public.materials
       set author_name = new.display_name
     where uploaded_by = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_profiles_sync_material_author on public.profiles;
create trigger trg_profiles_sync_material_author
  after update of display_name on public.profiles
  for each row execute function public.sync_material_author_name();

-- 5. POLÍTICAS RLS EM public.materials (TODOS CARREGAM; AUTOR OU MOD EDITA/APAGA)
alter table public.materials enable row level security;

drop policy if exists "materials_select_authenticated" on public.materials;
create policy "materials_select_authenticated" on public.materials
  for select to authenticated
  using (true);

drop policy if exists "materials_insert_admin" on public.materials;
drop policy if exists "materials_insert_authenticated" on public.materials;
create policy "materials_insert_authenticated" on public.materials
  for insert to authenticated
  with check (auth.uid() is not null and uploaded_by = auth.uid());

drop policy if exists "materials_update_admin" on public.materials;
drop policy if exists "materials_update_owner_or_admin" on public.materials;
create policy "materials_update_owner_or_admin" on public.materials
  for update to authenticated
  using (uploaded_by = auth.uid() or public.is_admin())
  with check (uploaded_by = auth.uid() or public.is_admin());

drop policy if exists "materials_delete_admin" on public.materials;
drop policy if exists "materials_delete_owner_or_admin" on public.materials;
create policy "materials_delete_owner_or_admin" on public.materials
  for delete to authenticated
  using (uploaded_by = auth.uid() or public.is_admin());

-- 6. POLÍTICAS RLS NO BUCKET PRIVADO 'materials' (SUPABASE STORAGE)
-- Todos os autenticados lêem e carregam ficheiros novos; só o dono (owner/owner_id) ou MOD atualiza/apaga.
drop policy if exists "materials_storage_read_auth" on storage.objects;
create policy "materials_storage_read_auth" on storage.objects
  for select to authenticated
  using (bucket_id = 'materials');

drop policy if exists "materials_storage_insert_admin" on storage.objects;
drop policy if exists "materials_storage_insert_auth" on storage.objects;
create policy "materials_storage_insert_auth" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'materials' and auth.uid() is not null);

drop policy if exists "materials_storage_update_admin" on storage.objects;
drop policy if exists "materials_storage_update_owner_or_admin" on storage.objects;
create policy "materials_storage_update_owner_or_admin" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'materials'
    and (owner = auth.uid() or owner_id = auth.uid()::text or public.is_admin())
  )
  with check (
    bucket_id = 'materials'
    and (owner = auth.uid() or owner_id = auth.uid()::text or public.is_admin())
  );

drop policy if exists "materials_storage_delete_admin" on storage.objects;
drop policy if exists "materials_storage_delete_owner_or_admin" on storage.objects;
create policy "materials_storage_delete_owner_or_admin" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'materials'
    and (owner = auth.uid() or owner_id = auth.uid()::text or public.is_admin())
  );
