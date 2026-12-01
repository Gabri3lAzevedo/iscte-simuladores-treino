# LTDIA Hub · ISCTE-Sintra

Portal académico colaborativo estático alojado em **GitHub Pages** com backend **Supabase** para a turma da Licenciatura em **Tecnologias Digitais e Inteligência Artificial (LTDIA) · ISCTE-Sintra**.

URL público: `https://gabri3lazevedo.github.io/ltdia-hub/`

---

## Funcionalidades Principais

- **Perfis Estilo Netflix:** registo rápido apenas com nome, palavra-passe e avatar personalizado (cor livre, emoji ou foto) com sincronização de tentativas e favoritos na nuvem.
- **Colaboração Aberta para a Turma:** qualquer colega autenticado pode carregar PowerPoints, Resumos (PDF/PPTX/HTML) e Simuladores de Treino/Exames (`.html` com Drag & Drop), com autoria validada no servidor (`por <Nome>`).
- **Pódio de Contribuidores:** ranking geral e por categoria (`1 pt` por PowerPoint, Resumo ou Simulador; `+3 pts` por ideia de funcionalidade aprovada).
- **Configurações Avançadas:** 9 temas (6 escuros e 3 claros), cor de destaque livre, escala de texto, tipo de letra, largura de leitura, densidade e controlo de acordeões.
- **Painel de Moderação:** métricas globais da turma, detalhe individual por aluno, gestão de Materiais (com monitor de quota Storage), gestão de Disciplinas, atribuição de Ideias (`+3 pts`) e publicador de simuladores.

---

## Estrutura do Repositório

```text
/
├── index.html                  # Portal principal (Auth, Hub, Cadeiras, Pódio, Moderação)
├── simulador.html              # Wrapper iframe com sincronização automática de tentativas
├── material.html               # Visualizador seguro de PDFs, PPTX e Resumos HTML
├── assets/
│   ├── css/style.css           # 9 temas, preferências, pódio e responsividade mobile
│   ├── img/favicon.svg         # Logótipo vetorial LTDIA Hub
│   └── js/                     # app.js, prefs.js, materials.js, publisher.js, podium.js, sync.js, supabase-client.js
├── data/                       # Catálogo JSON por cadeira (courses.json, prog.json, fad.json...)
├── simuladores/<uc>/<teste>/   # Ficheiros .html autónomos dos simuladores
├── scripts/scan_simulators.py  # Atualização automática do catálogo JSON
├── supabase/
│   ├── functions/              # Edge Function publish-simulator (simuladores + disciplinas)
│   └── sql/                    # Schemas e migrações SQL (BD, RLS colaborativa, Storage e Ideias)
└── .github/workflows/          # auto-catalog.yml, validate.yml e keepalive.yml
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
