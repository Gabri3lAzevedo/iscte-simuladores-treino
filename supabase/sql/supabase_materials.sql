-- ============================================================================
-- LTDIA Hub · ISCTE-Sintra
-- Módulo de Materiais (PowerPoint e Resumos) — Tabela + Bucket
-- Para políticas RLS colaborativas e triggers, executar também:
-- supabase/sql/fase3a_materiais_colaborativos.sql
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
  author_name text,
  created_at timestamptz not null default now()
);

create index if not exists idx_materials_course_section
  on public.materials (course_id, section, created_at desc);

-- 2. BUCKET PRIVADO NO SUPABASE STORAGE (50 MB por ficheiro)
insert into storage.buckets (id, name, public, file_size_limit)
values ('materials', 'materials', false, 52428800)
on conflict (id) do update
set public = false, file_size_limit = 52428800;
