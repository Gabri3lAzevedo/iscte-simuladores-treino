-- ============================================================================
-- LTDIA Hub · ISCTE-Sintra
-- Fase 8 (v3.2) — Permitir Fichas & Exames em PDF nas secções "testes" e "exame"
-- Executar uma vez no Supabase SQL Editor (100% idempotente)
-- ============================================================================

do $$
declare
  r record;
begin
  for r in
    select conname
      from pg_constraint
     where conrelid = 'public.materials'::regclass
       and contype = 'c'
       and pg_get_constraintdef(oid) ilike '%section%'
  loop
    execute format('alter table public.materials drop constraint if exists %I', r.conname);
  end loop;
end $$;

alter table public.materials
  add constraint materials_section_check
  check (section in ('powerpoint', 'resumos', 'testes', 'exame'));
