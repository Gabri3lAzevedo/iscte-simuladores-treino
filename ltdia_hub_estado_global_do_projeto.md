# LTDIA Hub — Estado Global do Projeto & Especificação Técnica

> **Versão Atual:** `v3.4`  
> **Última Atualização:** 3 de Dezembro de 2026  
> **Finalidade deste documento:** Fonte única de verdade sobre a arquitetura, funcionalidades ativas, modelo de base de dados (Supabase), Edge Functions, workflows CI/CD, chaves de persistência e histórico de versões do **LTDIA Hub**.

---

## 1. Visão Geral & Contexto

O **LTDIA Hub** é um portal académico colaborativo para a Licenciatura em Tecnologias Digitais e Inteligência Artificial (**LTDIA**) no **ISCTE-Sintra**, reunindo PowerPoints, Resumos, Testes de Treino, Exames cronometrados, Pódio de Contribuidores, Novidades Recentes, Mini-Chat em tempo real e Painel de Moderação.

- **URL de Produção (GitHub Pages):** `https://gabri3lazevedo.github.io/ltdia-hub/`
- **Repositório GitHub:** `https://github.com/Gabri3lAzevedo/ltdia-hub`
- **Diretório Local (CachyOS Linux):** `/home/gabriel/OneDrive/!Iscte Sintra/zExtra e Projetos (uni)/iscte-simuladores-treino/`
- **Stack:**
  - **Frontend:** HTML5 semântico, CSS3 moderno (9 temas + cor de destaque livre) e Vanilla JavaScript modular (zero frameworks, zero build step).
  - **Backend (BaaS):** **Supabase** (PostgreSQL + Auth + Row Level Security + Realtime + Storage privado + Edge Function Deno/TypeScript).
  - **Automação:** GitHub Actions (`auto-catalog.yml`, `validate.yml` e `keepalive.yml`) e função Fish local `pub-sim "mensagem"`.

---

## 2. Esquema de Versionamento & Histórico

- **Formato:** `vMAJOR.MINOR` (fonte única de verdade em `assets/js/version.js` → `window.PORTAL_VERSION`).
- **Indicador Visual:** Chip discreto `.version-chip` fixo nas barras superiores (`index.html`, `simulador.html` e `material.html`), sem tapar conteúdo.

### Histórico de Versões
- **`v3.4` (04-Dez-2026) — Suporte a Documentos Word & Semelhantes (Ideia: Stefano +3 pts):**
  - **Novos Formatos (`materials.js`, `app.js`, `fase10_word_docs_v34.sql`):** suporte completo a `.docx`, `.doc`, `.odt` e `.rtf` em Resumos, PowerPoints, Testes de Treino e Exame Final (além de `.odp` em PowerPoints), com MIME types dedicados e badge azul `.badge-ext-doc`.
  - **Pré-visualização Nativa (`material.html`):** documentos Word (`.docx`/`.doc`) abrem diretamente via Microsoft Office Online Embed; documentos `.odt`/`.odp`/`.rtf` abrem via Google Docs Viewer (TTL curto de 300 s), mantendo download direto, `✓ Visto`, `👍 Útil` e Modo Foco.
- **`v3.3` (03-Dez-2026) — Avisos Amarelos nas Cadeiras (MOD) & Fix Dupla Animação no Login:**
  - **Avisos de Ajuda nas Cadeiras (`fase9_course_notices_v33.sql`, `app.js`, `index.html`, `style.css`):** tabela `public.course_notices` (atualização instantânea sem rebuild do Pages), badge amarelo compacto `⚠ Precisa de ajuda` no topo dos cartões do Hub, faixa discreta `#course-help-callout` dentro da cadeira e botão 1-clique + edição rápida de texto (`✎`) em `Moderação → Cadeiras`.
  - **Fix da Dupla Animação no Login (`style.css`, `app.js`):** removida a animação base `rise` de `.gate-card` que re-disparava aos 380 ms quando `.is-view-enter` era removida, `#auth-gate` com fade limpo e `focus({ preventScroll: true })` nos campos de autenticação.
- **`v3.2` (03-Dez-2026) — Fichas & Exames em PDF em "Testes de Treino" e "Exame Final":**
  - **Migração SQL (`fase8_pdf_testes_exames_v32.sql`):** alargada a constraint `CHECK` de `public.materials.section` para aceitar `'powerpoint'`, `'resumos'`, `'testes'` e `'exame'`.
  - **Dropzone Unificada `.html` + `.pdf` (`materials.js`, `app.js`, `index.html`):** a zona de publicação de Testes de Treino e Exame Final aceita agora tanto simuladores `.html` (GitHub) como 1 ou múltiplos PDFs em simultâneo (Supabase Storage, upload instantâneo com fila editável e escolha de Teste/Pasta).
  - **Lista Unificada & Ecossistema Completo (`app.js`, `community.js`, `utils.js`, `material.html`):** PDFs e simuladores HTML partilham os mesmos acordeões por teste/pasta com pesquisa, `★ Fixados`, `✓ Visto`, `👍 Útil`, anexos no Chat (`k: 'mat'` abrindo `material.html`), `Ctrl+K`, Pódio (`+1 pt` em Testes + Exames), Moderação e botão `← Testes` / `← Exame` em `material.html`.
- **`v3.1.1` (03-Dez-2026) — Alinhamento Estável (Zero Layout Shift) & Animações Fluidas:**
  - **Centragem fixa (`style.css`, `index.html`, `app.js`):** `scrollbar-gutter: stable` em desktop (elimina o salto horizontal de 8 px nos títulos/conteúdo e 15 px no sino/chat entre páginas curtas e longas), `padding-top` fixo e altura reservada em `#hub-sem-sub` no Hub (zero salto vertical ao alternar 1.º ↔ 2.º Semestre), `.view-header` fixo ao trocar de secção na cadeira e `#app-shell` sem `transform` para manter a sidebar fixa ancorada.
  - **Fluidez sem vibrações (`style.css`, `app.js`, `community.js`):** curva suave `cubic-bezier(0.25, 1, 0.5, 1)` sem `scale()` subpixel, remoção de animações em classes persistentes (`.is-fav`, `.is-seen`, `.is-voted`, `.is-mine`), acordeões animados apenas no clique manual e Chat animado apenas ao abrir.
- **`v3.1` (03-Dez-2026) — Sistema de Animações Clean & Micro-Interações (60fps):**
  - **Transições GPU-only (`style.css`, `app.js`):** curva unificada `--ease` (`cubic-bezier(0.22, 1, 0.36, 1)`), fade-out suave da Splash Screen sem atrasar interação, transições one-shot ao trocar de ecrã, secção da cadeira, vista de Auth e abas da Moderação, e cascata ultra-rápida na entrada inicial dos Perfis e do Hub.
  - **Overlays & Feedback Táctil (`style.css`, `app.js`, `simulador.html`, `material.html`):** modais com escala+elevação subtil, paleta `Ctrl+K` em drop-in, Novidades e Chat ancorados aos respetivos cantos, saída suave dos toasts (`.is-leaving`), micro-pop em `★`/`✓`/`👍`/reações, hover refinado em linhas/KPIs, rotação subtil do ícone de tema, feedback `:active` global e respeito estrito por `data-motion="reduced"` e `prefers-reduced-motion`.
- **`v3.0` (03-Dez-2026) — Presença em Tempo Real, Modo Foco, Atalhos & 2.º Semestre:**
  - **Presença em Tempo Real (`community.js`, `app.js`, `simulador.html`):** canal volátil `ltdia-presence-live` via Supabase Realtime Presence (zero escritas na BD) mostrando quem está online no topo do Chat (`#chat-presence-strip`) e quantos colegas estão ativos na cadeira (`#course-presence-pill`).
  - **Modo Foco & Atalhos (`simulador.html`, `material.html`):** botão `⤢` para ocultar a barra superior (com botão flutuante `⤡ Sair do Foco`) e atalhos de teclado em `material.html` (`←`/`→` navegar entre aulas, `V` alternar Visto, `F` Modo Foco, `Esc` sair).
  - **Pré-visualização do 2.º Semestre no Hub (`index.html`, `app.js`, `style.css`):** seta discreta a tracejado à direita para alternar para o 2.º semestre com as 5 futuras UCs (`AED`, `CMA`, `EA`, `IA`, `PGP`) em cartões tracejados neutros com hover suave e bloqueados.
- **`v2.9` (03-Dez-2026) — Timeline de Próximas Avaliações no Hub:**
  - **Catálogo estático (`data/timeline.json`):** registo simples das próximas avaliações da turma (MAT Teste 3, MAT/PROG/F.A.D Exame 1.ª Época e TOT Teste), incluído no `CORE_SHELL` do `sw.js` para funcionar offline.
  - **Timeline no Hub (`index.html`, `app.js`, `style.css`):** linha cronológica horizontal alinhada sob as 5 cadeiras em desktop (e vertical compacta em mobile), com contagem decrescente automática (`Hoje`, `Amanhã`, `em Xd`), destaque visual na próxima prova, ocultação automática de provas já realizadas e abertura direta da cadeira/secção ao clicar.
- **`v2.8` (03-Dez-2026) — Fecho da Auditoria Completa (Cold Boot Offline & Edge Cases):**
  - **Arranque Offline a Frio (`sw.js`, `app.js`, `simulador.html`):** `sw.js` passa a fazer cache Stale-While-Revalidate do `supabase.min.js` (jsDelivr) e `app.js` / `simulador.html` incluem fallback offline via `portal_cached_profile` / `portal_owner_uid` quando `!window.PortalDB`.
  - **Isolamento & Sincronização entre Separadores (`sync.js`, `app.js`):** `clearUserLocalData()` limpa `matFavorites`/`matSeen` de `portal_prefs` e invalida a cache de `PortalPrefs`; listener `storage` em `app.js` recarrega `matFavorites`/`matSeen` quando `material.html` atualiza `portal_prefs` noutro separador.
  - **Chat, Links & Robustez (`community.js`, `app.js`, `material.html`):** Realtime `DELETE` limpa `state.pinnedMessage` e re-renderiza a barra de pin; `enterAuthenticatedApp()` dá prioridade a `?course=&section=` mesmo em `freshLogin`; `boot()` de `material.html` protegido com `try/catch` global.
- **`v2.7` (03-Dez-2026) — Pesquisa Visível, Ações em `material.html`, Links Diretos & Chat Pro:**
  - **Pesquisa Global Visível (`index.html`, `app.js`):** botão `🔍` no Hub, na Sidebar Desktop (`Ctrl+K`) e na Mobile Topbar abrindo `#cmdk-modal` com 1 toque; debounce de 140 ms na pesquisa das listas.
  - **Links Diretos & Redirect Pós-Login (`utils.js`, `app.js`, `materials.js`, `simulador.html`, `material.html`):** botão `🔗 Copiar link` em cada simulador e material + gravação de `portal_post_login_redirect` em `sessionStorage` para saltar diretamente para o recurso partilhado após autenticação.
  - **Ações Diretas em `material.html`:** navegação `‹ Anterior` / `Próximo ›` na mesma cadeira/secção, auto-marcação `✓ Visto` sincronizada na nuvem, botão `👍 Útil` com contador em tempo real, copiar link `🔗` e download via signed URL direta.
  - **Chat Pro (`fase7_chat_v27.sql`, `community.js`, `style.css`):** mensagem fixada (`📌 Pin`) pelo `MOD` no topo do Chat, agrupamento de mensagens seguidas do mesmo autor (< 5 min), divisória `Novas mensagens`, formatação `` `código inline` ``, menções `@colega` com autocomplete e destaque na bolha, e edição inline das próprias mensagens (`✎` + `(editada)`) sincronizada via Realtime `UPDATE`.
- **`v2.6` (02-Dez-2026) — Estabilidade Offline, Segurança de Sync & Polimento Final:**
  - **Arranque Offline & Sync Seguro (`app.js`, `sync.js`, `simulador.html`):** `enterAuthenticatedApp` arranca offline via `portal_cached_profile` e `.catch()` em `hydrateSessionData`; `pushSimulatorAttempts` nunca apaga histórico na nuvem a partir de `localStorage` vazio; `hydrateSessionData` faz merge por `fingerprint` (preservando tentativas offline por enviar) e união de arrays em `matFavorites`/`matSeen`; `queueOfflineSync` preserva `allowDeletes` e `prevHadLocal`; pill de `simulador.html` mostra contagem pendente e polling pausa em separadores ocultos (4 s).
  - **Isolamento de Contas & Prefs (`app.js`):** fonte única para `matFavorites`/`matSeen` em `portal_prefs` (limpos no `handleLogout`), `toggleTheme()` sincroniza tema completo na nuvem e `handleImportFile()` bloqueia chaves internas (`portal_cached_profile`, `portal_offline_sync_queue`).
  - **Chat & Materiais (`community.js`, `materials.js`, `material.html`):** fix definitivo em `disconnect()` (`realtimeSubscribed = false` + `clearInterval(timeTickTimer)`), fecho do picker de reações ao clicar fora/Escape, `replyExcerpt` sem quebras de linha, `linkifySafe` sem pontuação final, `readSeenTs` estritamente por utilizador; em Materiais: `setTimeout(0)` no clique em Abrir, preservação de acordeões abertos, estado vazio contextual, ordenação `Mais úteis 👍`, badge `🏆 Mais útil` e TTL de 300 s no signedUrl mobile.
  - **PWA & QoL (`pwa.js`, `sw.js`, `app.js`, `index.html`):** toast clicável de nova versão do Service Worker, banner fino persistente `#offline-banner`, cache de `Ctrl+K` por abertura com bloqueio quando outro modal está aberto, atalho `/` para pesquisar na lista (`Esc` limpa) e `apple-touch-icon.png` no `CORE_SHELL`.
- **`v2.5` (02-Dez-2026) — Consolidação (`utils.js` + CSS), Modo Offline Real & Extras de Estudo:**
  - **Arquitetura limpa (`utils.js` + `style.css`):** utilitários duplicados em 8 ficheiros centralizados em `window.PortalUtils` (incluindo `countContributions`) e limpeza de regras CSS sobrepostas entre fases históricas.
  - **Modo Offline Real (`sw.js`, `sync.js`, `simulador.html`, `app.js`):** app shell completo pré-cacheados no Service Worker, Stale-While-Revalidate para `simuladores/*.html`, fallback `ignoreSearch` para `simulador.html?id=...`, fila persistente `portal_offline_sync_queue` quando sem rede (`Guardado offline ✈`) e auto-sincronização ao voltar online.
  - **Extras de Estudo (`fase6_extras_v25.sql`, `materials.js`, `community.js`, `app.js`):** Favoritos (`★`), Visto (`✓`) com filtros rápidos e sincronização em `user_state.prefs`, botão `Útil 👍` em Materiais (`material_votes`), e Respostas com citação clicável (`↩`) + Reações com 6 emojis (`👍 🔥 😂 ❤️ 👏 🤯`, Realtime) no Chat.
- **`v2.4` (02-Dez-2026) — Segurança, Bugs Reais (Grupo 1) & Performance/QoL (Grupo 2):**
  - **Segurança (`fase5_seguranca_prefs_v24.sql`, `material.html`, cliente, Edge Function):** triggers `BEFORE INSERT` em `chat_messages` e `activity_feed` (autoria real e restrição de avisos/ideias ao MOD), sincronização automática de `author_name` ao editar perfil, validação hex/data-URI de avatares na BD e cliente, isolamento `sandbox="allow-scripts"` + `srcdoc` em Resumos HTML, whitelist de chaves no `handleImportFile()` e validação de metadados no `publish`.
  - **Correção de Bugs Reais (`sync.js`, `app.js`, `materials.js`, `community.js`, `index.html`, `publisher.js`):** `ignoreDuplicates: true` + `parseCompletedAt()` preservando `completed_at` real, `hydrateSessionData` sem apagar progresso local do mesmo dono, acordeões preservados ao fixar estrela/Alt+Tab, botões Apagar com `aria-busy` sem destruir ícones SVG, fila de upload sincronizada em tempo real, recovery do Chat no `visibilitychange` (PWA), chaves `SEEN_*` por utilizador, `textarea` auto-grow com `e.isComposing`, pesquisa da Moderação sem apagar formulários de Cadeiras/Ideias e watchdog 8s + `<noscript>` na splash.
  - **Performance & QoL:** Preferências sincronizadas na nuvem (`user_state.prefs`), cache em memória em `prefs.js`, `Promise.all` no arranque, debounce em favoritos/preferências, polling do Chat apenas quando Realtime não está `SUBSCRIBED`, downloads via signed URL direta, deteção de duplicados no upload, paginação >1000 tentativas na Moderação, paleta global `Ctrl+K`, drop global seguro, fix `popstate` e limpeza de `.version-badge` morto.
- **`v2.3` (02-Dez-2026) — Afinação Mobile (Hub, Títulos Largos & Chat):**
  - **Hub de Cadeiras na escala dos Perfis:** caixas `min(116px, calc((100vw - 3.2rem) / 3))` quadradas com sigla `1.55rem` e nome `0.85rem`.
  - **Títulos dos Testes/Exames a largura total:** corrigido o grid `.sim-row` (`minmax(0, 1fr) auto 30px` com `main main star`), eliminando o espaço morto entre o título e a estrela.
  - **Chat sem teclado automático & anti-autofill:** foco automático desativado em mobile ao abrir o Chat, composer convertido para `<div role="group">` + `<textarea rows="1">` (evitando a barra de passwords/carteira/localização do Chrome) e bolhas ligeiramente mais compactas.
- **`v2.2` (02-Dez-2026) — Mobile UX Redesign & Adaptador Automático de Simuladores:**
  - **Hub de Cadeiras Compacto:** cartões em 3 colunas centradas (`106px`) igualando o equilíbrio do ecrã de Perfis (todas as 5 cadeiras visíveis sem scroll).
  - **Chat Página Inteira + Navegação Mobile:** botão `Cadeiras` movido para a barra superior (à esquerda do pill da cadeira), tab `Chat` adicionada à barra inferior (`Slides | Resumos | Testes | Exame | Chat`) abrindo o Chat em ecrã inteiro sem botão flutuante sobre os testes.
  - **Versão Fixa na Barra (`version.js`):** badge discreto `.version-chip` integrado diretamente nas barras superiores (Auth, Hub, Sidebar, Topbar Mobile, Moderação, `simulador.html` e `material.html`), nunca tapando conteúdo.
  - **Listas Respiráveis em Mobile:** dropzone de 1 linha, unidades do acordeão truncadas, estrela à direita dando largura total ao título e botões `Editar`/`Apagar` por ícone em ecrãs pequenos.
  - **Adaptador Mobile Automático em `simulador.html`:** injeção de CSS responsivo no `<iframe>` de mesma origem corrigindo overflow horizontal, grelhas de modos, tabelas e gráfico Bom Condutor nos 21 simuladores existentes sem alterar os `.html` originais.
- **`v2.1` (02-Dez-2026) — PWA Instalável (Android/iOS/Desktop) & Experiência Mobile Nativa:**
  - **Instalação Nativa PWA:** adicionados `manifest.webmanifest`, `sw.js` (Network-First sem intercetar Supabase), 4 ícones PNG (`192`, `512`, `maskable-512`, `apple-touch-icon`) e `assets/js/pwa.js` com botão `Instalar App` no Hub, Sidebar e Preferências + `<meta name="theme-color">` sincronizado com os 9 temas.
  - **Topbar do Hub Mobile corrigido:** layout em 2 linhas limpas com o nome do perfil visível e todos os ícones (incluindo `MOD`) alinhados no topo.
  - **Chat & Materiais Mobile:** Chat aberto como bottom-sheet full-width adaptado ao teclado virtual (`visualViewport`), botão rápido `💬` em cada PowerPoint/Resumo/Teste/Exame para anexar ao Chat com 1 toque sem Drag & Drop, e posicionamento dinâmico consoante a existência de barra inferior (`body.screen-course`).
  - **PDFs no Chrome Android & Navegação Nativa:** `material.html` usa Google Docs Viewer em mobile + botão `Abrir PDF`, `simulador.html` usa `100dvh` + `safe-area-inset`, links abrem dentro da PWA instalada sem saltar para abas externas e o botão Back do Android navega/fecha overlays via `popstate`.
- **`v2.0` (01-Dez-2026) — Auditoria Completa, Correção de Bugs Críticos & Limpeza Estrutural:**
  - **Fix Crítico no Chat e Novidades (`community.js`):** corrigido `ReferenceError: ptsSuffix is not defined` em `buildRefCardHtml()` ao enviar anexos no Chat e aplicado `${ptsSuffix}` (`+1`/`+N`/`+3`) nos badges das Novidades + acessibilidade de teclado (`Enter`/`Space`) nos cartões anexados.
  - **Botão `"Eliminar o meu perfil"` funcional (`prefs.js`):** adicionado listener em `#pref-delete-account-btn` na aba `"Dados e Sistema"`.
  - **Logout limpo (`app.js`):** movido `PortalCommunity.disconnect()` e `updateNotifBadges(0)` do `catch` de `fetchAllMaterials()` para `handleLogout()`, fechando o canal Realtime e o polling de 5 s ao trocar de perfil.
  - **Preservação de estado em Materiais (`app.js`):** `window.focus` deixa de re-renderizar `"PowerPoint"` / `"Resumos"`, evitando perder a fila de upload ou pesquisa ao fazer Alt+Tab.
  - **HTML, Tema e Preferências (`index.html`, `simulador.html`, `app.js`):** removida tag `</div>` órfã em `index.html`, aplicada cor `"custom"` logo no `<head>` (zero flash), respeitada a preferência `"Mostrar nota 0–20"` em `buildListRowHtml()` e sincronizado `data-theme` em `simulador.html`.
  - **Contagem de perguntas em F.A.D (`scripts/scan_simulators.py`, `publisher.js`, `data/fad.json`):** adicionado fallback `options: [` para detetar automaticamente o número de perguntas dos 7 diagnósticos em `simuladores/fad/teste1/`.
  - **Limpeza de Dead Code (`style.css`, `index.html`, `app.js`, `sync.js`):** removidos 25 seletores CSS obsoletos da v1.3, consolidadas regras duplicadas das Novidades/Chat, removido `#soon-state`, referências DOM inexistentes (`kpiCompleted*`, `editSimAuthorList`, `hubError`) e escrita inútil de `VIEW_MODE_KEY`; adicionada limpeza de chaves `fp_` no logout.
- **`v1.10` (01-Dez-2026):** Avatar do autor real em Ideias (`resolveProfile` prioriza `authorName`) e gravação de `created.user_id` ao atribuir pontos.
- **`v1.9` (01-Dez-2026):** Fix de propagação (`stopPropagation` + `composedPath`) para impedir o fecho das Novidades ao clicar nos filtros internos.
- **`v1.8` (01-Dez-2026):** Anexos clicáveis no Chat (Drag & Drop de PowerPoints, Resumos, Testes e Exames + seletor `📎` com salto direto e destaque visual), clique na barra superior do Chat para recolher/reabrir, e ajustes de texto no Pódio/Ideias.
- **`v1.7` (01-Dez-2026):** Splash screen de arranque (`#app-splash`), Moderação > Alunos renovada (Estado Online/Hoje/Offline, Tentativas, Contribuições, Última Atividade), data de criação da conta e notas `certas/total (pct%)` no Detalhe do Aluno, suporte a split-screen desktop (`>=640px` com rato sem modo mobile), fechar Novidades ao clicar fora, bloqueio de scroll chaining e modal dedicado `"Editar Material"`.
- **`v1.5 – v1.6` (01-Dez-2026):** Filtros das Novidades numa única linha, caixa de texto do Chat em `<input type="text">` de 1 linha e correção de `flex-shrink` no popover de Novidades.
- **`v1.4` (01-Dez-2026):** Popover `"Novidades Recentes"` no topo direito, Mini-Chat flutuante estilo Gmail (`"Chat · LTDIA Hub"`) com Realtime + polling incremental de 5 s, deslocação dinâmica do badge de versão e gerador `supabase/sql/backfill_novidades.sql`.
- **`v1.3` (01-Dez-2026):** Uniformização `"Testes + Exames"`, cor de perfil aplicada como contorno em fotos carregadas (`.has-photo`), migração `"disciplina"` → `"cadeira"` e módulo inicial de Comunidade.
- **`v1.0 – v1.2` (01-Dez-2026):** Lançamento inicial estilo Netflix (Auth, Hub, Cadeiras, Moderação, Storage, Edge Function), preferências avançadas (9 temas + cor livre), colaboração aberta, Pódio de Contribuidores, ocultação do botão `"Voltar"` interno nos simuladores, regresso contextual nos materiais e sistema de versões.

---

## 3. Arquitetura & Estrutura de Ficheiros

| Ficheiro / Pasta | Responsabilidade Principal |
| :--- | :--- |
| **`index.html`** | Portal principal: Splash screen, Auth Gate, Hub de Cadeiras, Página da Cadeira (sidebar recolhível + lista), Painel de Moderação e modais (Editar Perfil, Detalhe do Aluno, Preferências, Pódio, Editar Simulador, Editar Material). |
| **`simulador.html`** | Wrapper `<iframe>` que hidrata `localStorage`, oculta botões `"Voltar"` internos, mantém `data-theme` sincronizado e grava novas tentativas automaticamente em `public.attempts`. |
| **`material.html`** | Visualizador autenticado para o bucket privado `materials` (PDF via URL assinado de 1h, PPTX via Office Embed + download, Resumos HTML via `Blob text/html`). |
| **`assets/css/style.css`** | Tokens claro/escuro, 9 temas, cor livre, preferências avançadas, Pódio, Novidades Popover, Mini-Chat estilo Gmail, split-screen desktop e barra inferior mobile. |
| **`manifest.webmanifest` / `sw.js` / `assets/js/pwa.js`** | Manifest PWA instalável, Service Worker Network-First, ícones PNG e botão `Instalar App` + `theme-color` dinâmico. |
| **`assets/js/version.js`** | Fonte única de verdade da versão (`window.PORTAL_VERSION`) e badge fixo no canto inferior direito. |
| **`assets/js/utils.js`** | Utilitários partilhados (`PortalUtils`): `escapeHtml`, `safeGet/Set/Remove`, `normName`, validação e renderização de avatares, `isMobileViewport` e `countContributions`. |
| **`assets/js/prefs.js`** | Preferências (`portal_prefs`), temas, cor livre, densidade, acordeões, export/import, reposição e eliminação de conta própria. |
| **`assets/js/supabase-client.js`** | Cliente Supabase, normalização `@username`, Auth sem email visível, perfis e invocação da Edge Function `publish-simulator`. |
| **`assets/js/sync.js`** | Sincronização bidirecional `localStorage` ↔ Supabase (`attempts`, `user_state`), deduplicação por `fingerprint`, limpeza por utilizador (`moodle_*`, `sim_*`, `fp_*`) e recorte de avatares em canvas (128×128px). |
| **`assets/js/materials.js`** | Upload Drag & Drop multi-ficheiros para Supabase Storage, pesquisa, inversão de ordem, itens arrastáveis para o Chat e delegação de edição ao modal `"Editar Material"`. |
| **`assets/js/publisher.js`** | Publicador Drag & Drop de simuladores `.html` (inline nas cadeiras e na Moderação) com deteção automática de metadados e `numPerguntas`. |
| **`assets/js/podium.js`** | Cálculo do ranking geral e por categoria (`PPT`, `Resumos`, `Testes + Exames`, `Ideias`) e renderização do modal Pódio + Mural de Ideias. |
| **`assets/js/community.js`** | Popover `"Novidades Recentes"` (filtros, pontos `+1`/`+3`, click-outside, scroll lock, avisos `MOD`) e Mini-Chat estilo Gmail (Realtime + polling 5 s, Drag & Drop de anexos `[[REF:...]]`, picker `📎`). |
| **`assets/js/app.js`** | Controlador central: ecrãs, split-screen auto-rail, catálogo, KPIs, filtros, salto para anexos (`focusItemByRef`), Moderação e modais. |
| **`scripts/scan_simulators.py`** | Scanner Python automático de `simuladores/<uc>/<teste>/*.html` para `data/<uc>.json` e `data/courses.json`. |
| **`supabase/functions/publish-simulator/index.ts`** | Edge Function Deno/TypeScript com ações `publish`, `update_simulator`, `delete`, `create_course`, `update_course`, `delete_course` e `delete_profile`. |
| **`supabase/sql/`** | `supabase_schema.sql`, `supabase_materials.sql`, `fase3a_materiais_colaborativos.sql`, `fase4b_podio_ideias.sql`, `supabase_community.sql` e `backfill_novidades.sql`. |

---

## 4. Base de Dados & Segurança (Supabase)

- **Projeto:** `iscte-simuladores` (`https://eiglbnlnqchacdmhybwr.supabase.co`)
- **Tabelas (todas com Row Level Security ativo):**
  - `public.profiles`: `id`, `username`, `display_name`, `avatar_bg`, `avatar_emoji`, `avatar_img`, `role` (`student` | `admin`), `created_at`.
  - `public.attempts`: tentativas dos simuladores com chave única `(user_id, simulator_id, fingerprint)`.
  - `public.user_state`: `favorites`, `last_opened`, `dark_mode`, `view_mode`, `updated_at`.
  - `public.materials`: catálogo de PowerPoints e Resumos com `author_name` e triggers de proteção de autoria/update.
  - `public.feature_ideas`: ideias de funcionalidades aprovadas pelo `MOD` (+3 pts no Pódio).
  - `public.chat_messages`: mensagens do Mini-Chat (Realtime ativo; `user_id` com `ON DELETE CASCADE`).
  - `public.activity_feed`: histórico de Novidades Recentes (Realtime ativo; `user_id` com `ON DELETE SET NULL`).
- **Storage:** Bucket privado `materials` (limite 50 MB/ficheiro; todos os autenticados lêem/carregam; dono ou `MOD` atualiza/apaga).

---

## 5. Chaves de Persistência Local (`localStorage` & `sessionStorage`)

| Chave | Armazenamento | Finalidade |
| :--- | :--- | :--- |
| `moodle_sim_dark_mode` | `localStorage` | Sincroniza modo escuro/claro entre o portal e os simuladores `.html` autónomos. |
| `portal_prefs` | `localStorage` | Tema visual, cor de destaque (`accent` + `customAccent`), escala, fonte, largura, cantos, densidade, acordeões e comportamento das listas. |
| `portal_favorites` | `localStorage` | IDs dos simuladores fixados com estrela (`★`). |
| `portal_last_opened` | `localStorage` | Último simulador aberto para o banner `"Continuar último simulador"`. |
| `portal_sidebar_collapsed` | `localStorage` | Preferência recolhida/expandida da barra lateral em desktop. |
| `portal_owner_uid` | `localStorage` | UID do dono dos dados locais para isolamento entre contas. |
| `portal_last_seen_feed` / `portal_last_seen_chat` | `localStorage` | Timestamps de leitura para contagem de badges não lidos nas Novidades e no Chat. |
| `portal_chat_dock_state` | `localStorage` | Estado do Mini-Chat (`closed`, `open`, `minimized`, `expanded`). |
| `portal_session_screen` / `_course` / `_section` / `_admin_tab` / `_admin_return` | `sessionStorage` | Restaura exatamente o ecrã/cadeira/secção após `F5` ou regresso de `simulador.html` / `material.html`. |

---

## 6. Fluxo de Desenvolvimento & Publicação (Fish · CachyOS)

```fish
cd "/home/gabriel/OneDrive/!Iscte Sintra/zExtra e Projetos (uni)/iscte-simuladores-treino"
git pull
python -m http.server 8000
# Após validar em http://localhost:8000:
pub-sim "chore(v3.4): mensagem do commit"
```
