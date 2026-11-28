# Simuladores LTDIA · ISCTE-Sintra

Portal web estático para reunir e acompanhar o progresso nos simuladores de treino de testes e exames da Licenciatura em Tecnologias Digitais e Inteligência Artificial (LTDIA) do ISCTE-Sintra.

Todo o progresso, tentativas e preferência de tema (Claro/Escuro) são guardados localmente no navegador de cada utilizador através de `localStorage`.

---

## Como adicionar um novo simulador (Guia para colegas via browser GitHub)

Não precisas de instalar Git nem de usar terminal. Podes fazer tudo diretamente no site do GitHub em 3 passos:

1. **Fazer upload do ficheiro `.html`**
   - Navega até à pasta da cadeira e do teste correspondente (por exemplo: `simuladores/prog/teste3/`).
   - Clica em **Add file** → **Upload files**, arrasta o teu ficheiro `.html` (ex.: `meu_simulador.html`) e faz **Commit changes**.

2. **Registar o simulador em `data/prog.json`**
   - Abre o ficheiro `data/prog.json` no GitHub e clica no ícone de edição (**Edit this file**).
   - Cola o bloco seguinte dentro do array `[ ... ]` (não te esqueças da vírgula a separar do objeto anterior, se já existirem outros):

   ```json
   {
     "id": "prog-teste3-meu-simulador",
     "titulo": "Título do Simulador",
     "teste": "Teste 3",
     "unidades": "U5, U6 e U7",
     "tipo": "Treino",
     "autor": "O Teu Nome",
     "numPerguntas": 15,
     "caminho": "simuladores/prog/teste3/meu_simulador.html",
     "storageKey": "chave_localstorage_usada_no_simulador",
     "suportaDarkMode": true
   }
   ```

3. **Guardar e validar**
   - Clica em **Commit changes** (ou abre um Pull Request).
   - O GitHub Actions irá validar automaticamente se o JSON está bem formatado e se o caminho do ficheiro `.html` existe.

---

## Testar localmente

Como o portal carrega os ficheiros JSON via `fetch()`, os navegadores bloqueiam pedidos a partir de `file://`. Inicia um servidor HTTP local na raiz do repositório:

```fish
python -m http.server 8000
```

Depois abre `http://localhost:8000` no navegador.

Para atualizar automaticamente `data/<uc>.json` a partir dos ficheiros `.html` existentes em `simuladores/`:

```fish
python scripts/scan_simulators.py
```
