# LTDIA Hub — Estado Global do Projeto & Especificação Técnica

> **Versão Atual:** `v1.2`  
> **Última Atualização:** 1 de Dezembro de 2026  
> **Finalidade deste documento:** Servir como fonte única de verdade sobre a arquitetura, funcionalidades ativas, modelo de base de dados (Supabase), Edge Functions, workflows CI/CD, chaves de persistência e histórico de versões do **LTDIA Hub**. Qualquer programador ou agente de IA pode consultar este ficheiro para compreender o estado completo do projeto sem inspecionar todo o código-fonte.

---

## 1. Visão Geral & Contexto

O **LTDIA Hub** é um portal académico colaborativo para a turma da Licenciatura em Tecnologias Digitais e Inteligência Artificial (**LTDIA**) no **ISCTE-Sintra**, reunindo simuladores de treino interativos, exames cronometrados, PowerPoints, resumos, progresso sincronizado na nuvem, pódio e ferramentas de moderação.

- **URL de Produção (GitHub Pages):** `https://gabri3lazevedo.github.io/ltdia-hub/`
- **Repositório GitHub:** `https://github.com/Gabri3lAzevedo/ltdia-hub`
- **Diretório Local (CachyOS Linux):** `/home/gabriel/OneDrive/!Iscte Sintra/zExtra e Projetos (uni)/iscte-simuladores-treino/`
- **Ambiente Operacional:** CachyOS (Arch Linux, KDE Plasma Wayland, Fish Shell) com publicação rápida via função Fish `pub-sim "mensagem"`.
- **Filosofia do Stack:**
  - **Frontend:** HTML5 semântico, CSS3 moderno (tokens claro/escuro + múltiplos temas) e Vanilla JavaScript modular (zero frameworks, zero build step).
  - **Backend (BaaS):** **Supabase** (PostgreSQL + Auth + Row Level Security + Storage privado + Edge Functions em Deno/TypeScript), plano gratuito (500 MB Postgres, 1 GB Storage, 5 GB Egress/mês).
  - **Automação:** GitHub Actions para auto-catalogação de simuladores, validação de JSONs e *keep-alive* do Supabase.

---

## 2. Esquema de Versionamento & Histórico

- **Formato:** `vMAJOR.MINOR` (fonte única de verdade em `assets/js/version.js` → `window.PORTAL_VERSION`).
- **Indicador Visual:** Badge discreto e permanente no canto inferior direito (`index.html`, `simulador.html` e `material.html`), permitindo confirmar de imediato após `Ctrl + Shift + R` que o GitHub Pages publicou a nova versão.
- **Regras de Incremento:**
  - `v1.x` (`v1.1`, `v1.2`, `v1.3`...): Incrementado a cada melhoria pontual, ajuste de UI, nova funcionalidade menor ou correção de bug.
  - `v2.0`: Reservado para grandes alterações estruturais ou mudanças arquiteturais maiores.

### Histórico de Versões
- **`v1.2` (01-Dez-2026) — Navegação Contextual, Limpeza de Simuladores & Sistema de Versões:**
  - **Badge Permanente de Versão (`assets/js/version.js`):** Fonte única de verdade da versão exibida no canto inferior direito de todas as páginas do portal.
  - **Regresso Contextual nos Materiais e Simuladores (`material.html`, `simulador.html`, `app.js`):** O botão superior passa a mostrar `"← PowerPoints"` ou `"← Resumos"` e envia `?course=<uc>&section=<sec>` + `sessionStorage`, regressando diretamente à cadeira e secção certas em vez do Hub.
  - **Ocultação do Botão `"Voltar"` Interno (`simulador.html`):** O wrapper `<iframe>` oculta automaticamente botões `"Voltar"` redundantes dentro dos simuladores `.html` autónomos.
  - **Documentação Central (`PROJECT_STATE.md`):** Criação da especificação técnica e changelog do projeto.
- **`v1.1` (01-Dez-2026) — Rebranding para LTDIA Hub, Preferências, Colaboração & Pódio:**
  - Renomeação do portal e repositório para **LTDIA Hub** (`ltdia-hub`).
  - Painel de **Preferências (`⚙️`)** com 5 temas (`Escuro`, `Meia-Noite`, `Nord`, `Claro Suave`, `Sépia / Papel`), 6 cores de destaque, densidade (`Confortável` / `Compacta`) e ordem padrão das listas.
  - Botão de inversão de ordem (`⇅`) nas listas de Simuladores, PowerPoints e Resumos.
  - Atribuição de autor (`por <Nome>`) nos materiais e módulo **Pódio** / sugestões de funcionalidades.
  - Fix do alinhamento de badges (`PDF`, `HTML`, `Tipo`) em títulos compridos e organização dos ficheiros SQL em `supabase/sql/`.
- **`v1.0` (01-Dez-2026) — Lançamento Inicial para a Turma:**
  - Autenticação estilo Netflix (sem email visível, compatível com Google Autofill) com construtor de avatar (cor livre, qualquer emoji ou foto recortada a 128×128px).
  - Hub de Cadeiras estilo Netflix com as 5 UCs do 1.º semestre (`PROG`, `F.A.D`, `MAT`, `TOT`, `APTT`).
  - Página dedicada por cadeira com sidebar recolhível (carril de `84px` em desktop, drawer em mobile) e vista 100% em lista.
  - Sincronização automática de tentativas de simuladores via `simulador.html` + `sync.js` (sem modificar os `.html` originais).
  - Módulo de PowerPoints e Resumos em **Supabase Storage** privado com upload Drag & Drop multi-ficheiros e visualizador `material.html`.
  - Painel de **Moderação** (`role = "admin"`) com KPIs da turma, detalhe por aluno, estatísticas por simulador, atividade recente e publicador Drag & Drop via Edge Function (`publish-simulator`).

---

## 3. Arquitetura do Sistema

```mermaid
flowchart TD
    subgraph Frontend: GitHub Pages
        IDX[index.html<br/>Auth · Hub · Cadeira · Moderação]
        SIM[simulador.html<br/>Wrapper iframe + Auto-Sync]
        MAT[material.html<br/>Visualizador PDF / PPTX / HTML]
        JS[app.js · prefs.js · sync.js<br/>materials.js · publisher.js · version.js]
    end

    subgraph Backend: Supabase
        AUTH[Supabase Auth<br/>username@ltdia.iscte.app]
        DB[(PostgreSQL + RLS<br/>profiles · attempts · user_state · materials)]
        ST[(Storage Privado<br/>bucket: materials)]
        EDGE[Edge Function<br/>publish-simulator]
    end

    subgraph GitHub Repo & CI
        GH[GitHub Contents/Git API<br/>simuladores/ & data/*.json]
        ACT[GitHub Actions<br/>auto-catalog · validate · keepalive]
    end

    IDX & SIM & MAT --> JS
    JS <--> AUTH & DB & ST
    JS -->|JWT + Admin/Auth| EDGE
    EDGE -->|GH_PAT| GH
    GH --> ACT
```

---

## 4. Estrutura de Ficheiros & Responsabilidades

| Ficheiro / Pasta | Responsabilidade Principal |
| :--- | :--- |
| **`index.html`** | Portal principal com os 4 ecrãs: Auth Gate (perfis), Hub de Cadeiras, Página da Cadeira (sidebar recolhível + lista) e Painel de Moderação + modais. |
| **`simulador.html`** | Wrapper `<iframe>` que hidrata o `localStorage` do utilizador, oculta botões `"Voltar"` internos e sincroniza automaticamente novas tentativas para `public.attempts`. |
| **`material.html`** | Visualizador autenticado para o bucket privado `materials` (PDF via URL assinado de 1h, PPTX via Office Embed + download, Resumos HTML via `Blob text/html`). |
| **`assets/css/style.css`** | Tokens de design, 5 temas visuais, 6 cores de destaque, densidade compacta, sidebar recolhível, lista responsiva, modais, publicador e badge de versão. |
| **`assets/img/favicon.svg`** | Logótipo vetorial geométrico do LTDIA Hub. |
| **`assets/js/version.js`** | Fonte única de verdade da versão (`window.PORTAL_VERSION`) e injeção automática do badge fixo no canto inferior direito. |
| **`assets/js/prefs.js`** | Gestão de preferências (`portal_prefs`), temas, cores de destaque, densidade e sincronização com `moodle_sim_dark_mode`. |
| **`assets/js/supabase-client.js`** | Cliente Supabase, normalização de `@username`, login/registo sem email visível, CRUD de perfil e invocação da Edge Function `publish-simulator`. |
| **`assets/js/sync.js`** | Motor bidirecional entre `localStorage` e Supabase (`attempts` e `user_state`), deduplicação por `fingerprint` e recorte de avatares em canvas. |
| **`assets/js/materials.js`** | Upload Drag & Drop multi-ficheiros para Supabase Storage, gestão de grupos/pastas, pesquisa, ordenação e download autenticado. |
| **`assets/js/publisher.js`** | Interface Drag & Drop para publicar novos simuladores `.html` com deteção automática de título, `storageKey`, n.º de perguntas e unidades. |
| **`assets/js/app.js`** | Controlador principal do portal: navegação entre ecrãs, restauração de sessão/URL (`?course=&section=`), KPIs, filtros, favoritos, export/import e Moderação. |
| **`data/courses.json`** | Lista de cadeiras ativas (`prog`, `fad`, `mat`, `tot`, `aptt`), sigla, nome, semestre, cor e caminho do respetivo catálogo `data/<uc>.json`. |
| **`simuladores/<uc>/<teste>/`** | Ficheiros `.html` autónomos dos simuladores de treino e exames. |
| **`scripts/scan_simulators.py`** | Scanner Python que atualiza automaticamente `data/<uc>.json` e `data/courses.json` a partir dos `.html` em `simuladores/`. |
| **`supabase/functions/publish-simulator/`** | Edge Function Deno/TypeScript que valida JWT e faz commits atómicos na API do GitHub (`publish` e `delete`). |
| **`supabase/sql/`** | Schemas SQL de referência (`supabase_schema.sql`, `supabase_materials.sql`). |
| **`.github/workflows/`** | `auto-catalog.yml` (scanner automático), `validate.yml` (integridade dos JSONs) e `keepalive.yml` (ping de 3 em 3 dias ao Supabase). |

---

## 5. Base de Dados & Segurança (Supabase)

- **Projeto:** `iscte-simuladores` (`https://eiglbnlnqchacdmhybwr.supabase.co`)
- **Tabelas Principais (todas com Row Level Security ativo):**
  - `public.profiles`: `id`, `username`, `display_name`, `avatar_bg`, `avatar_emoji`, `avatar_img`, `role` (`student` | `admin`), `created_at`.
  - `public.attempts`: `user_id`, `simulator_id`, `course_id`, `teste`, `storage_key`, `fingerprint`, `certas`, `total`, `pct`, `tempo_seg`, `raw_attempt`, `completed_at`. Chave única `(user_id, simulator_id, fingerprint)`.
  - `public.user_state`: `user_id`, `favorites`, `last_opened`, `dark_mode`, `view_mode` (`list`), `updated_at`.
  - `public.materials`: `id`, `course_id`, `section` (`powerpoint` | `resumos`), `grupo`, `titulo`, `filename`, `file_ext`, `mime_type`, `size_bytes`, `storage_path`, `uploaded_by`, `created_at`.
- **Funções SQL:**
  - `public.is_admin()` (`SECURITY DEFINER`) para evitar recursão de RLS.
  - `public.get_public_profiles()` (RPC pública para o ecrã estilo Netflix; expõe apenas `username`, `display_name` e avatar).
- **Storage:** Bucket privado `materials` (limite 50 MB/ficheiro; leitura restrita a utilizadores autenticados).

---

## 6. Chaves de Persistência Local (`localStorage` & `sessionStorage`)

| Chave | Armazenamento | Finalidade |
| :--- | :--- | :--- |
| `moodle_sim_dark_mode` | `localStorage` | Sincroniza modo escuro/claro entre o portal e os simuladores `.html` autónomos. |
| `portal_prefs` | `localStorage` | Tema visual, cor de destaque, densidade e ordem padrão das listas. |
| `portal_favorites` | `localStorage` | IDs dos simuladores fixados com estrela (`★`), sincronizado com `user_state`. |
| `portal_last_opened` | `localStorage` | Último simulador aberto para o banner `"Continuar último simulador"`. |
| `portal_sidebar_collapsed` | `localStorage` | Estado recolhido/expandido da barra lateral em desktop. |
| `portal_owner_uid` | `localStorage` | UID do utilizador dono dos dados locais para isolamento entre contas no mesmo browser. |
| `portal_session_course` | `sessionStorage` | Cadeira ativa na aba atual (restaurada em `F5` ou ao voltar de um simulador/material). |
| `portal_session_section` | `sessionStorage` | Secção ativa (`powerpoint`, `resumos`, `testes`, `exame`). |

---

## 7. Fluxo de Desenvolvimento & Publicação (Fish · CachyOS)

1. **Testar localmente:**
   ```fish
   cd "/home/gabriel/OneDrive/!Iscte Sintra/zExtra e Projetos (uni)/iscte-simuladores-treino"
   git pull
   python -m http.server 8000
   ```
2. **Incrementar versão antes de publicar:**
   - Editar `window.PORTAL_VERSION` em `assets/js/version.js` (ex.: `v1.2` → `v1.3`) e registar a entrada no Histórico deste ficheiro `PROJECT_STATE.md`.
3. **Publicar para o GitHub Pages:**
   ```fish
   pub-sim "feat(v1.3): descrição curta da alteração"
   ```
4. **Confirmar em produção:**
   - Aguardar ~45 segundos, fazer `Ctrl + Shift + R` e confirmar que o badge no canto inferior direito mudou para a nova versão.