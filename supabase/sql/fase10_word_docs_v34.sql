-- ============================================================================
-- LTDIA Hub · ISCTE-Sintra
-- Fase 10 (v3.4) — Suporte a Documentos Word (.docx, .doc) e Semelhantes (.odt, .rtf, .odp)
-- Executar uma vez no Supabase SQL Editor (100% idempotente)
-- ============================================================================

-- 1. Se o bucket "materials" tiver lista explícita de allowed_mime_types, acrescentar MIME types de Word/ODT/RTF/ODP
-- (Se allowed_mime_types for NULL, mantém NULL porque já aceita todos os formatos.)
update storage.buckets
   set allowed_mime_types = (
         select array(
           select distinct m
             from unnest(
               allowed_mime_types || array[
                 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                 'application/msword',
                 'application/vnd.oasis.opendocument.text',
                 'application/vnd.oasis.opendocument.presentation',
                 'application/rtf',
                 'text/rtf',
                 'application/octet-stream'
               ]
             ) as m
         )
       )
 where id = 'materials'
   and allowed_mime_types is not null;

-- 2. Se existir alguma constraint CHECK em public.materials sobre file_ext, atualizar para incluir os novos formatos
do $$
declare
  r record;
  had_ext_chk boolean := false;
begin
  for r in
    select conname
      from pg_constraint
     where conrelid = 'public.materials'::regclass
       and contype = 'c'
       and pg_get_constraintdef(oid) ilike '%file_ext%'
  loop
    had_ext_chk := true;
    execute format('alter table public.materials drop constraint if exists %I', r.conname);
  end loop;

  if had_ext_chk then
    alter table public.materials
      add constraint materials_file_ext_check
      check (lower(file_ext) in ('pdf', 'pptx', 'ppt', 'odp', 'html', 'htm', 'docx', 'doc', 'odt', 'rtf'));
  end if;
end $$;
