# LTDIA Hub · ISCTE-Sintra

Portal académico colaborativo estático alojado em **GitHub Pages** com backend **Supabase** para a turma da Licenciatura em **Tecnologias Digitais e Inteligência Artificial (LTDIA) · ISCTE-Sintra**.

URL público: `https://gabri3lazevedo.github.io/ltdia-hub/`

---

## Funcionalidades Principais

- **Perfis Estilo Netflix:** registo rápido apenas com nome, palavra-passe e avatar personalizado (cor livre aplicada como fundo ou contorno da foto, qualquer emoji ou foto recortada a 128×128px) com sincronização de tentativas e favoritos na nuvem.
- **Colaboração Aberta:** qualquer utilizador autenticado pode carregar PowerPoints, Resumos (PDF/PPTX/HTML) e Simuladores de Treino/Exames (`.html` com Drag & Drop), editar os seus ficheiros em modal dedicado e partilhar com a turma (`por <Nome>`).
- **Novidades Recentes & Mini-Chat Estilo Gmail:** popover de novidades no topo direito (com filtros em linha única, pontos `+1`/`+3`, salto direto para a cadeira e avisos `MOD`) e mini-chat flutuante em tempo real (Realtime + polling incremental de 5 s) com suporte a arrastar PowerPoints, Resumos, Testes e Exames como anexos clicáveis.
- **Pódio de Contribuidores:** ranking geral e por categoria (`1 pt` por PowerPoint, Resumo ou Testes + Exames; `+3 pts` por ideia de funcionalidade aprovada) + Mural de Ideias Implementadas.
- **Configurações Avançadas:** 9 temas (6 escuros e 3 claros), cor de destaque livre sem flash no arranque, escala de texto, tipo de letra, largura de leitura, cantos, densidade, inversão de listas e controlo de acordeões.
- **Painel de Moderação:** estado online/recente/offline dos perfis, tentativas, contribuições, detalhe individual com data de criação da conta, gestão de Materiais (com quota Storage), gestão de Cadeiras, atribuição de Ideias (`+3 pts`) e publicador de simuladores.

---

## Estrutura do Repositório

```text
/
├── index.html                          # Portal principal (Splash, Auth, Hub, Cadeiras, Moderação)
├── simulador.html                      # Wrapper iframe com sincronização automática de tentativas
├── material.html                       # Visualizador seguro de PDFs, PPTX e Resumos HTML
├── ltdia_hub_estado_global_do_projeto.md # Especificação técnica completa e changelog (v1.0 -> v2.0)
├── assets/
│   ├── css/style.css                   # 9 temas, preferências, pódio, novidades, chat e responsivo
│   ├── img/favicon.svg                 # Logótipo vetorial LTDIA Hub
│   └── js/                             # app.js, community.js, prefs.js, materials.js, publisher.js, podium.js, sync.js, supabase-client.js, version.js
├── data/                               # Catálogo JSON por cadeira (courses.json, prog.json, fad.json...)
├── simuladores/<uc>/<teste>/           # Ficheiros .html autónomos dos simuladores
├── scripts/scan_simulators.py          # Atualização automática do catálogo JSON
├── supabase/
│   ├── functions/publish-simulator/    # Edge Function Deno/TS (simuladores, cadeiras e perfis)
│   └── sql/                            # Schemas, RLS colaborativa, Storage, Ideias, Comunidade e Backfill
└── .github/workflows/                  # auto-catalog.yml, validate.yml e keepalive.yml
```

---

## Como Testar Localmente (Fish · CachyOS)

```fish
git pull
python -m http.server 8000
```

Abrir `http://localhost:8000` no navegador (não abrir via `file://` devido a CORS nos `fetch()`).

## Publicar Alterações Locais

```fish
pub-sim "mensagem do commit"
```
