# Simuladores LTDIA · ISCTE-Sintra

Portal web estático alojado em **GitHub Pages** com backend **Supabase** (autenticação de perfis estilo Netflix, sincronização de tentativas, painel de moderação e armazenamento privado de PowerPoints e Resumos) para a turma de **LTDIA · ISCTE-Sintra**.

URL público: `https://gabri3lazevedo.github.io/iscte-simuladores-treino/`

---

## Estrutura do Repositório

```text
/
├── index.html                  # Portal principal (Auth, Hub, Cadeiras, Moderação)
├── simulador.html              # Wrapper iframe com sincronização automática de notas
├── material.html               # Visualizador seguro de PDFs, PPTX e Resumos HTML
├── assets/
│   ├── css/style.css           # Temas (Escuro, Meia-Noite, Nord, Claro Suave, Sépia)
│   ├── img/favicon.svg         # Logótipo vetorial LTDIA
│   └── js/                     # app.js, prefs.js, materials.js, publisher.js, sync.js, supabase-client.js
├── data/                       # Catálogo JSON por cadeira (courses.json, prog.json, fad.json...)
├── simuladores/<uc>/<teste>/   # Ficheiros .html autónomos dos simuladores
├── scripts/scan_simulators.py  # Atualização automática do catálogo JSON
├── supabase/
│   ├── functions/              # Edge Function publish-simulator
│   └── sql/                    # Schemas SQL de referência (base de dados + storage)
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
