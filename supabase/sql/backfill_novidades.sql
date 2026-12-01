-- ============================================================================
-- LTDIA Hub · Backfill do Histórico de Novidades (100% idempotente)
-- Executa no SQL Editor do Supabase para preencher Novidades com itens antigos
-- ============================================================================

-- 1. Materiais antigos já existentes em public.materials (agrupados por cadeira/secção/grupo/autor/dia)
insert into public.activity_feed (user_id, author_name, action_type, course_id, course_sigla, section, context_label, summary, item_count, created_at)
select
  g.uploaded_by,
  g.author_name,
  g.section,
  g.course_id,
  g.course_sigla,
  g.section,
  nullif(g.grupo, 'Geral'),
  g.summary,
  g.cnt,
  g.ts
from (
  select
    max(m.uploaded_by::text)::uuid as uploaded_by,
    coalesce(nullif(trim(m.author_name), ''), 'Gabriel') as author_name,
    m.course_id,
    case lower(m.course_id)
      when 'fad' then 'F.A.D'
      when 'prog' then 'PROG'
      when 'mat' then 'MAT'
      when 'tot' then 'TOT'
      when 'aptt' then 'APTT'
      else upper(m.course_id)
    end as course_sigla,
    m.section,
    coalesce(nullif(trim(m.grupo), ''), 'Geral') as grupo,
    count(*)::int as cnt,
    max(m.created_at) as ts,
    case
      when count(*) = 1 and m.section = 'powerpoint' then
        coalesce(nullif(trim(m.author_name), ''), 'Gabriel') || ' adicionou o PowerPoint "' || max(m.titulo) || '"' ||
        case when coalesce(nullif(trim(m.grupo), ''), 'Geral') <> 'Geral' then ' em "' || coalesce(nullif(trim(m.grupo), ''), 'Geral') || '"' else '' end ||
        ' na cadeira "' || case lower(m.course_id) when 'fad' then 'F.A.D' else upper(m.course_id) end || '"'
      when count(*) > 1 and m.section = 'powerpoint' then
        coalesce(nullif(trim(m.author_name), ''), 'Gabriel') || ' adicionou ' || count(*) || ' PowerPoints' ||
        case when coalesce(nullif(trim(m.grupo), ''), 'Geral') <> 'Geral' then ' em "' || coalesce(nullif(trim(m.grupo), ''), 'Geral') || '"' else '' end ||
        ' na cadeira "' || case lower(m.course_id) when 'fad' then 'F.A.D' else upper(m.course_id) end || '"'
      when count(*) = 1 and m.section = 'resumos' then
        coalesce(nullif(trim(m.author_name), ''), 'Gabriel') || ' adicionou o resumo "' || max(m.titulo) || '"' ||
        case when coalesce(nullif(trim(m.grupo), ''), 'Geral') <> 'Geral' then ' em "' || coalesce(nullif(trim(m.grupo), ''), 'Geral') || '"' else '' end ||
        ' na cadeira "' || case lower(m.course_id) when 'fad' then 'F.A.D' else upper(m.course_id) end || '"'
      else
        coalesce(nullif(trim(m.author_name), ''), 'Gabriel') || ' adicionou ' || count(*) || ' resumos' ||
        case when coalesce(nullif(trim(m.grupo), ''), 'Geral') <> 'Geral' then ' em "' || coalesce(nullif(trim(m.grupo), ''), 'Geral') || '"' else '' end ||
        ' na cadeira "' || case lower(m.course_id) when 'fad' then 'F.A.D' else upper(m.course_id) end || '"'
    end as summary
  from public.materials m
  group by m.course_id, m.section, coalesce(nullif(trim(m.grupo), ''), 'Geral'), coalesce(nullif(trim(m.author_name), ''), 'Gabriel'), date_trunc('day', m.created_at)
) g
where not exists (
  select 1 from public.activity_feed f where f.summary = g.summary
);

-- 2. Testes e Exames já existentes no catálogo (data/*.json)
insert into public.activity_feed (author_name, action_type, course_id, course_sigla, section, context_label, summary, item_count, created_at)
select 'Gabriel', 'exame', 'fad', 'F.A.D', 'exame', 'Exame', 'Gabriel adicionou o exame "Simulador Final – F.A.D (45 de 135)" na cadeira "F.A.D"', 1, now() - interval '2 hours'
where not exists (select 1 from public.activity_feed where summary = 'Gabriel adicionou o exame "Simulador Final – F.A.D (45 de 135)" na cadeira "F.A.D"');
insert into public.activity_feed (author_name, action_type, course_id, course_sigla, section, context_label, summary, item_count, created_at)
select 'Luís', 'testes', 'fad', 'F.A.D', 'testes', 'Teste 1', 'Luís adicionou 6 testes em "Teste 1" na cadeira "F.A.D"', 6, now() - interval '4 hours'
where not exists (select 1 from public.activity_feed where summary = 'Luís adicionou 6 testes em "Teste 1" na cadeira "F.A.D"');
insert into public.activity_feed (author_name, action_type, course_id, course_sigla, section, context_label, summary, item_count, created_at)
select 'Gabriel', 'testes', 'fad', 'F.A.D', 'testes', 'Teste Moodle', 'Gabriel adicionou o teste "Simulador Oficial – Teste Exemplo F.A.D" em "Teste Moodle" na cadeira "F.A.D"', 1, now() - interval '6 hours'
where not exists (select 1 from public.activity_feed where summary = 'Gabriel adicionou o teste "Simulador Oficial – Teste Exemplo F.A.D" em "Teste Moodle" na cadeira "F.A.D"');
insert into public.activity_feed (author_name, action_type, course_id, course_sigla, section, context_label, summary, item_count, created_at)
select 'Gabriel', 'exame', 'prog', 'PROG', 'exame', 'Teste 2', 'Gabriel adicionou o exame "Simulador de Exame (15 Perguntas de 160 - Unidade 4)" na cadeira "PROG"', 1, now() - interval '8 hours'
where not exists (select 1 from public.activity_feed where summary = 'Gabriel adicionou o exame "Simulador de Exame (15 Perguntas de 160 - Unidade 4)" na cadeira "PROG"');
insert into public.activity_feed (author_name, action_type, course_id, course_sigla, section, context_label, summary, item_count, created_at)
select 'Gabriel', 'exame', 'prog', 'PROG', 'exame', 'Teste 3', 'Gabriel adicionou o exame "Simulador Final – Teste 3 (15 de 150 · U5, U6 e U7)" na cadeira "PROG"', 1, now() - interval '10 hours'
where not exists (select 1 from public.activity_feed where summary = 'Gabriel adicionou o exame "Simulador Final – Teste 3 (15 de 150 · U5, U6 e U7)" na cadeira "PROG"');
insert into public.activity_feed (author_name, action_type, course_id, course_sigla, section, context_label, summary, item_count, created_at)
select 'Gabriel', 'testes', 'prog', 'PROG', 'testes', 'Teste 2', 'Gabriel adicionou 5 testes em "Teste 2" na cadeira "PROG"', 5, now() - interval '12 hours'
where not exists (select 1 from public.activity_feed where summary = 'Gabriel adicionou 5 testes em "Teste 2" na cadeira "PROG"');
insert into public.activity_feed (author_name, action_type, course_id, course_sigla, section, context_label, summary, item_count, created_at)
select 'Gabriel', 'testes', 'prog', 'PROG', 'testes', 'Teste 3', 'Gabriel adicionou 5 testes em "Teste 3" na cadeira "PROG"', 5, now() - interval '14 hours'
where not exists (select 1 from public.activity_feed where summary = 'Gabriel adicionou 5 testes em "Teste 3" na cadeira "PROG"');

-- 3. Ideias de funcionalidades já premiadas em public.feature_ideas (se a tabela existir)
do $$
begin
  if to_regclass('public.feature_ideas') is not null then
    insert into public.activity_feed (user_id, author_name, action_type, summary, item_count, created_at)
    select
      i.user_id,
      i.author_name,
      'ideia',
      i.author_name || ' ganhou +' || i.points || ' pts no Pódio pela ideia "' || i.titulo || '"',
      1,
      i.created_at
    from public.feature_ideas i
    where not exists (
      select 1 from public.activity_feed f
      where f.summary = i.author_name || ' ganhou +' || i.points || ' pts no Pódio pela ideia "' || i.titulo || '"'
    );
  end if;
end $$;
