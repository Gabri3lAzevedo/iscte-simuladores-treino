-- ============================================================================
-- Simuladores LTDIA · ISCTE-Sintra
-- Módulo de Materiais (PowerPoint e Resumos) — Tabela + Supabase Storage + RLS
-- ============================================================================

-- 1. TABELA DE MATERIAIS (PDF, PPTX, PPT, HTML)
create table if not exists public.materials (
  id uuid primary key default gen_random_uuid(),
  course_id text not null,
  section text not null check (section in ('powerpoint', 'resumos')),
  grupo text not null default 'Geral',
  titulo text not null check (char_length(trim(titulo)) between 1 and 160),
  filename text not null,
  file_ext text not null check (file_ext in ('pdf', 'pptx', 'ppt', 'html', 'htm')),
  mime_type text,
  size_bytes bigint not null default 0,
  storage_path text unique not null,
  uploaded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_materials_course_section
  on public.materials (course_id, section, created_at desc);

-- 2. RLS NA TABELA public.materials
alter table public.materials enable row level security;

drop policy if exists "materials_select_authenticated" on public.materials;
create policy "materials_select_authenticated" on public.materials
  for select to authenticated
  using (true);

drop policy if exists "materials_insert_admin" on public.materials;
create policy "materials_insert_admin" on public.materials
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "materials_update_admin" on public.materials;
create policy "materials_update_admin" on public.materials
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "materials_delete_admin" on public.materials;
create policy "materials_delete_admin" on public.materials
  for delete to authenticated
  using (public.is_admin());

-- 3. BUCKET PRIVADO NO SUPABASE STORAGE (50 MB por ficheiro)
insert into storage.buckets (id, name, public, file_size_limit)
values ('materials', 'materials', false, 52428800)
on conflict (id) do update
set public = false, file_size_limit = 52428800;

-- 4. POLÍTICAS DE ACESSO NO SUPABASE STORAGE (só utilizadores com conta lêem; só MOD envia/apaga)
drop policy if exists "materials_storage_read_auth" on storage.objects;
create policy "materials_storage_read_auth" on storage.objects
  for select to authenticated
  using (bucket_id = 'materials');

drop policy if exists "materials_storage_insert_admin" on storage.objects;
create policy "materials_storage_insert_admin" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'materials' and public.is_admin());

drop policy if exists "materials_storage_update_admin" on storage.objects;
create policy "materials_storage_update_admin" on storage.objects
  for update to authenticated
  using (bucket_id = 'materials' and public.is_admin())
  with check (bucket_id = 'materials' and public.is_admin());

drop policy if exists "materials_storage_delete_admin" on storage.objects;
create policy "materials_storage_delete_admin" on storage.objects
  for delete to authenticated
  using (bucket_id = 'materials' and public.is_admin());
