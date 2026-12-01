(function () {
  'use strict';

  const COURSE_PRESETS = {
    prog: { sigla: 'PROG', nome: 'Fundamentos de Programação', semestre: '1.º Semestre', cor: '#2563eb' },
    fad: { sigla: 'F.A.D', nome: 'Fundamentos de Análise de Dados', semestre: '1.º Semestre', cor: '#16a34a' },
    mat: { sigla: 'MAT', nome: 'Matemática Aplicada', semestre: '1.º Semestre', cor: '#7c3aed' },
    tot: { sigla: 'TOT', nome: 'Trabalho, Organizações e Tecnologia', semestre: '1.º Semestre', cor: '#d97706' },
    aptt: { sigla: 'APTT', nome: 'Apresentações em Público com Técnicas Teatrais', semestre: '1.º Semestre', cor: '#db2777' },
  };

  function makeSlug(text) {
    return String(text || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'simulador';
  }

  function sanitizeFilename(rawName) {
    const base = String(rawName || 'simulador.html').replace(/\.html?$/i, '');
    const clean = base
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .replace(/^[_.-]+|[_.-]+$/g, '')
      .replace(/_{2,}/g, '_');
    return `${clean || 'simulador'}.html`;
  }

  function inferTipo(filename, titulo) {
    const txt = `${filename} ${titulo}`.toLowerCase();
    if (txt.includes('exame') || txt.includes('final')) return 'Exame';
    if (txt.includes('master') || txt.includes('oficial') || txt.includes('banco')) return 'Banco Oficial';
    if (txt.includes('pratica') || txt.includes('prática')) return 'Prática';
    return 'Treino';
  }

  function extractUnidades(filename, titulo) {
    const sources = [titulo, filename];
    for (let i = 0; i < sources.length; i++) {
      const src = String(sources[i] || '');
      const multi = src.match(/\b(?:unidades?|u)\s*(\d+(?:\s*[,e&+\-]\s*(?:u)?\d+)+)/i);
      if (multi) {
        const nums = multi[0].match(/\d+/g) || [];
        if (nums.length > 1) {
          return `${nums.slice(0, -1).map(function (n) { return 'U' + n; }).join(', ')} e U${nums[nums.length - 1]}`;
        }
      }
      const single = src.match(/\b(?:unidade\s*|u)(\d+)\b/i);
      if (single) return `U${single[1]}`;
      const snake = src.match(/(?:^|[_\-])u(\d+)(?:[_\-]|$)/i);
      if (snake) return `U${snake[1]}`;
    }
    return '';
  }

  function inferTesteFromText(filename, titulo) {
    const src = `${titulo} ${filename}`;
    const m = src.match(/teste\s*[_\-\s]*(\d+)/i);
    if (m) return { folder: `teste${m[1]}`, label: `Teste ${m[1]}` };
    if (/exame/i.test(src)) return { folder: 'exame', label: 'Exame' };
    return { folder: 'teste1', label: 'Teste 1' };
  }

  function decodeHtmlEntities(str) {
    const txt = document.createElement('textarea');
    txt.innerHTML = str;
    return txt.value;
  }

  function parseSimulatorHtml(htmlText, rawFilename, defaultUc) {
    const cleanFilename = sanitizeFilename(rawFilename);
    const stem = cleanFilename.replace(/\.html$/i, '');

    const titleMatch = htmlText.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const titulo = titleMatch
      ? decodeHtmlEntities(titleMatch[1].replace(/\s+/g, ' ').trim())
      : stem.replace(/[_-]+/g, ' ');

    let storageKey = '';
    const skMatch = htmlText.match(/STORAGE_KEY\s*=\s*["']([^"']+)["']/);
    if (skMatch) {
      storageKey = skMatch[1].trim();
    } else {
      const re = /localStorage\.(?:getItem|setItem)\(\s*["']([^"']+)["']/g;
      let m;
      while ((m = re.exec(htmlText)) !== null) {
        if (m[1] !== 'moodle_sim_dark_mode' && !m[1].endsWith('_stats')) {
          storageKey = m[1];
          break;
        }
      }
    }
    if (!storageKey) {
      storageKey = `sim_${makeSlug(defaultUc || 'uc')}_${makeSlug(stem)}`;
    }

    let numPerguntas = 0;
    const qtdMatch = htmlText.match(/QTD_EXAME\s*=\s*(\d+)/);
    if (qtdMatch) {
      numPerguntas = parseInt(qtdMatch[1], 10);
    } else {
      const totalMatch = htmlText.match(/totalPerguntas\s*=\s*(\d+)/);
      if (totalMatch) {
        numPerguntas = parseInt(totalMatch[1], 10);
      } else {
        const titleNum = titulo.match(/(\d+)\s*(?:exerc[ií]cios?|perguntas?)/i);
        if (titleNum) {
          numPerguntas = parseInt(titleNum[1], 10);
        } else {
          const ansMatches = htmlText.match(/(?:"ans"|"correct")\s*:/g);
          numPerguntas = ansMatches ? ansMatches.length : 0;
        }
      }
    }

    const testeInfo = inferTesteFromText(cleanFilename, titulo);
    return {
      filename: cleanFilename,
      titulo,
      testeFolder: testeInfo.folder,
      testeLabel: testeInfo.label,
      unidades: extractUnidades(cleanFilename, titulo),
      tipo: inferTipo(cleanFilename, titulo),
      numPerguntas,
      storageKey,
      suportaDarkMode: htmlText.includes('moodle_sim_dark_mode'),
    };
  }

  function formatTesteFolder(label) {
    const clean = String(label || '').trim();
    const m = clean.match(/^teste\s*(\d+)$/i);
    if (m) return `teste${m[1]}`;
    return makeSlug(clean).replace(/-/g, '_') || 'geral';
  }

  function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function mountPublisher(container, ctx) {
    // ctx: { courses, simulators, defaultAuthor, onPublished, showToast }
    const pubState = {
      file: null,
      htmlContent: '',
      fileSizeKb: 0,
      uc: (ctx.courses[0] && ctx.courses[0].id) || 'prog',
      isNewUc: false,
      newUcId: '',
      newUcSigla: '',
      newUcNome: '',
      newUcSemestre: '1.º Semestre',
      newUcCor: '#16a34a',
      teste: 'Teste 3',
      filename: '',
      titulo: '',
      tipo: 'Treino',
      unidades: '',
      autor: ctx.defaultAuthor || 'Gabriel',
      numPerguntas: 0,
      storageKey: '',
      suportaDarkMode: true,
      overwrite: false,
      submitting: false,
      error: '',
      success: null,
    };

    function getAllUcOptions() {
      const map = new Map();
      for (let i = 0; i < ctx.courses.length; i++) {
        const c = ctx.courses[i];
        map.set(c.id, { id: c.id, sigla: c.sigla, nome: c.nome, existing: true });
      }
      Object.keys(COURSE_PRESETS).forEach(function (id) {
        if (!map.has(id)) {
          const p = COURSE_PRESETS[id];
          map.set(id, { id, sigla: p.sigla, nome: p.nome, existing: false });
        }
      });
      return Array.from(map.values());
    }

    function readFileObj(file) {
      if (!file) return;
      if (!/\.html?$/i.test(file.name)) {
        pubState.error = 'Seleciona um ficheiro ".html" válido.';
        render();
        return;
      }
      const reader = new FileReader();
      reader.onload = function (e) {
        const text = String(e.target.result || '');
        const parsed = parseSimulatorHtml(text, file.name, pubState.uc);
        pubState.file = file;
        pubState.htmlContent = text;
        pubState.fileSizeKb = Math.max(1, Math.round(file.size / 1024));
        pubState.filename = parsed.filename;
        pubState.titulo = parsed.titulo;
        pubState.teste = parsed.testeLabel;
        pubState.unidades = parsed.unidades;
        pubState.tipo = parsed.tipo;
        pubState.numPerguntas = parsed.numPerguntas;
        pubState.storageKey = parsed.storageKey;
        pubState.suportaDarkMode = parsed.suportaDarkMode;
        pubState.error = '';
        pubState.success = null;

        // Tentar inferir cadeira se o nome/título mencionar F.A.D ou MAT
        const low = `${file.name} ${parsed.titulo}`.toLowerCase();
        if (low.includes('f.a.d') || low.includes('analise de dados') || low.includes('análise de dados') || /\bfad\b/.test(low)) {
          pubState.uc = 'fad';
          pubState.isNewUc = false;
        } else if (low.includes('matematica') || low.includes('matemática') || /\bmat\b/.test(low)) {
          pubState.uc = 'mat';
          pubState.isNewUc = false;
        }

        render();
      };
      reader.readAsText(file, 'utf-8');
    }

    function render() {
      const ucOptions = getAllUcOptions();
      const targetUc = pubState.isNewUc ? makeSlug(pubState.newUcId) : pubState.uc;
      const targetFolder = formatTesteFolder(pubState.teste);
      const targetPath = pubState.filename ? `simuladores/${targetUc}/${targetFolder}/${pubState.filename}` : '';

      const keyCollision = pubState.storageKey
        ? ctx.simulators.find(function (s) {
            return s.storageKey === pubState.storageKey && s.caminho !== targetPath;
          })
        : null;

      const pathExists = targetPath
        ? ctx.simulators.some(function (s) { return s.caminho === targetPath; })
        : false;

      container.innerHTML = `
        <div class="publish-panel">
          <div id="pub-dropzone" class="dropzone" tabindex="0" role="button" aria-label="Carregar ficheiro HTML">
            <div class="dropzone-icon" aria-hidden="true">📤</div>
            <p class="dropzone-title">Arrasta um simulador <code>.html</code> para aqui ou clica para escolher</p>
            <p class="dropzone-sub">Os metadados (título, chave localStorage, perguntas e unidades) são detetados automaticamente.</p>
            <input id="pub-file-input" type="file" accept=".html,text/html" class="hidden">
          </div>

          ${pubState.file ? `
            <div class="publish-file-pill">
              <span><strong>${escapeHtml(pubState.file.name)}</strong> (${pubState.fileSizeKb} KB) → <code id="pub-path-preview">${escapeHtml(targetPath)}</code></span>
              <button id="pub-clear-file" type="button" class="btn btn-ghost btn-xs">Trocar ficheiro</button>
            </div>

            <form id="pub-form" class="publish-grid">
              <div class="form-field">
                <label for="pub-uc">Unidade Curricular</label>
                <select id="pub-uc" class="control-select">
                  ${ucOptions.map(function (o) {
                    const label = `${o.sigla} · ${o.nome}${o.existing ? '' : ' (criar UC)'}`;
                    return `<option value="${escapeHtml(o.id)}" ${!pubState.isNewUc && pubState.uc === o.id ? 'selected' : ''}>${escapeHtml(label)}</option>`;
                  }).join('')}
                  <option value="__new__" ${pubState.isNewUc ? 'selected' : ''}>+ Outra cadeira personalizada...</option>
                </select>
              </div>

              <div class="form-field">
                <label for="pub-teste">Teste / Avaliação</label>
                <input id="pub-teste" type="text" class="control-input" value="${escapeHtml(pubState.teste)}" placeholder="Ex.: Teste 1, Teste 3, Exame" required>
              </div>

              ${pubState.isNewUc ? `
                <div class="publish-new-course">
                  <div class="form-field">
                    <label for="pub-new-id">Pasta/ID (minúsculas)</label>
                    <input id="pub-new-id" type="text" class="control-input" value="${escapeHtml(pubState.newUcId)}" placeholder="ex.: bd" required>
                  </div>
                  <div class="form-field">
                    <label for="pub-new-sigla">Sigla</label>
                    <input id="pub-new-sigla" type="text" class="control-input" value="${escapeHtml(pubState.newUcSigla)}" placeholder="ex.: BD" required>
                  </div>
                  <div class="form-field">
                    <label for="pub-new-nome">Nome completo</label>
                    <input id="pub-new-nome" type="text" class="control-input" value="${escapeHtml(pubState.newUcNome)}" placeholder="Bases de Dados" required>
                  </div>
                  <div class="form-field">
                    <label for="pub-new-sem">Semestre</label>
                    <input id="pub-new-sem" type="text" class="control-input" value="${escapeHtml(pubState.newUcSemestre)}" placeholder="2.º Semestre" required>
                  </div>
                </div>
              ` : ''}

              <div class="form-field publish-span-2">
                <label for="pub-titulo">Título do Simulador</label>
                <input id="pub-titulo" type="text" class="control-input" value="${escapeHtml(pubState.titulo)}" required>
              </div>

              <div class="form-field">
                <label for="pub-tipo">Tipo</label>
                <select id="pub-tipo" class="control-select">
                  ${['Banco Oficial', 'Treino', 'Prática', 'Exame'].map(function (t) {
                    return `<option value="${t}" ${pubState.tipo === t ? 'selected' : ''}>${t}</option>`;
                  }).join('')}
                </select>
              </div>

              <div class="form-field">
                <label for="pub-unidades">Unidades / Capítulos</label>
                <input id="pub-unidades" type="text" class="control-input" value="${escapeHtml(pubState.unidades)}" placeholder="Ex.: U5, U6 e U7 ou Aulas 1–11">
              </div>

              <div class="form-field">
                <label for="pub-autor">Autor</label>
                <input id="pub-autor" type="text" class="control-input" value="${escapeHtml(pubState.autor)}" placeholder="Gabriel, Stefano, Pedro..." required>
              </div>

              <div class="form-field">
                <label for="pub-num">N.º de Perguntas</label>
                <input id="pub-num" type="number" min="0" class="control-input" value="${pubState.numPerguntas}">
              </div>

              <div class="form-field">
                <label for="pub-filename">Nome do ficheiro no GitHub</label>
                <input id="pub-filename" type="text" class="control-input" value="${escapeHtml(pubState.filename)}" required>
              </div>

              <div class="form-field">
                <label for="pub-storage-key">Chave localStorage (detetada)</label>
                <input id="pub-storage-key" type="text" class="control-input" value="${escapeHtml(pubState.storageKey)}" required>
              </div>

              ${keyCollision ? `
                <div class="publish-warning publish-span-2">
                  ⚠️ Atenção: a chave <code>${escapeHtml(pubState.storageKey)}</code> já está a ser usada em <strong>${escapeHtml(keyCollision.titulo)}</strong>. Se forem simuladores diferentes, altera a chave no HTML antes de publicar para não misturar notas.
                </div>
              ` : ''}

              ${pathExists ? `
                <div class="publish-warning publish-span-2">
                  ℹ️ Já existe um ficheiro em <code>${escapeHtml(targetPath)}</code>. Marca a caixa abaixo se quiseres substituí-lo por esta nova versão.
                </div>
              ` : ''}

              <label class="publish-checkbox-row publish-span-2">
                <input id="pub-overwrite" type="checkbox" ${pubState.overwrite || pathExists ? 'checked' : ''}>
                <span>Substituir se já existir ficheiro com o mesmo nome (atualizar versão)</span>
              </label>

              ${pubState.error ? `<p class="form-error publish-span-2">${escapeHtml(pubState.error)}</p>` : ''}

              <div class="publish-actions publish-span-2">
                <button id="pub-submit" type="submit" class="btn btn-primary" ${pubState.submitting ? 'disabled' : ''}>
                  ${pubState.submitting ? 'A publicar no GitHub...' : 'Publicar no GitHub Pages'}
                </button>
              </div>
            </form>
          ` : (pubState.error ? `<p class="form-error">${escapeHtml(pubState.error)}</p>` : '')}

          ${pubState.success ? `
            <div class="publish-success">
              <strong>✓ Simulador publicado com sucesso!</strong>
              <span>Ficheiro: <code>${escapeHtml(pubState.success.path)}</code></span>
              <span>O GitHub Pages fica atualizado em ~45 segundos. <a href="${escapeHtml(pubState.success.commitUrl)}" target="_blank" rel="noopener noreferrer">Ver commit no GitHub &rarr;</a></span>
            </div>
          ` : ''}
        </div>
      `;

      const dz = container.querySelector('#pub-dropzone');
      const fileInput = container.querySelector('#pub-file-input');

      dz.addEventListener('click', function () { fileInput.click(); });
      dz.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          fileInput.click();
        }
      });
      dz.addEventListener('dragover', function (e) {
        e.preventDefault();
        dz.classList.add('is-dragover');
      });
      dz.addEventListener('dragleave', function () {
        dz.classList.remove('is-dragover');
      });
      dz.addEventListener('drop', function (e) {
        e.preventDefault();
        dz.classList.remove('is-dragover');
        const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        readFileObj(f);
      });
      fileInput.addEventListener('change', function (e) {
        readFileObj(e.target.files && e.target.files[0]);
      });

      const clearBtn = container.querySelector('#pub-clear-file');
      if (clearBtn) {
        clearBtn.addEventListener('click', function () {
          pubState.file = null;
          pubState.htmlContent = '';
          pubState.error = '';
          render();
        });
      }

      const form = container.querySelector('#pub-form');
      if (!form) return;

      const ucSelect = container.querySelector('#pub-uc');
      ucSelect.addEventListener('change', function (e) {
        if (e.target.value === '__new__') {
          pubState.isNewUc = true;
        } else {
          pubState.isNewUc = false;
          pubState.uc = e.target.value;
        }
        render();
      });

      function syncFieldsFromDom() {
        pubState.teste = container.querySelector('#pub-teste').value;
        pubState.titulo = container.querySelector('#pub-titulo').value;
        pubState.tipo = container.querySelector('#pub-tipo').value;
        pubState.unidades = container.querySelector('#pub-unidades').value;
        pubState.autor = container.querySelector('#pub-autor').value;
        pubState.numPerguntas = parseInt(container.querySelector('#pub-num').value || '0', 10) || 0;
        pubState.filename = sanitizeFilename(container.querySelector('#pub-filename').value);
        pubState.storageKey = container.querySelector('#pub-storage-key').value.trim();
        pubState.overwrite = container.querySelector('#pub-overwrite').checked;
        if (pubState.isNewUc) {
          pubState.newUcId = container.querySelector('#pub-new-id').value.trim();
          pubState.newUcSigla = container.querySelector('#pub-new-sigla').value.trim();
          pubState.newUcNome = container.querySelector('#pub-new-nome').value.trim();
          pubState.newUcSemestre = container.querySelector('#pub-new-sem').value.trim();
        }
      }

      function updatePathPreview() {
        const preview = container.querySelector('#pub-path-preview');
        if (!preview) return;
        const ucVal = pubState.isNewUc
          ? makeSlug((container.querySelector('#pub-new-id') && container.querySelector('#pub-new-id').value) || 'uc')
          : pubState.uc;
        const tVal = formatTesteFolder(container.querySelector('#pub-teste').value);
        const fVal = sanitizeFilename(container.querySelector('#pub-filename').value);
        preview.textContent = `simuladores/${ucVal}/${tVal}/${fVal}`;
      }

      ['#pub-teste', '#pub-filename', '#pub-new-id'].forEach(function (sel) {
        const el = container.querySelector(sel);
        if (el) el.addEventListener('input', updatePathPreview);
      });

      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        syncFieldsFromDom();

        const finalUc = pubState.isNewUc ? makeSlug(pubState.newUcId) : pubState.uc;
        const preset = COURSE_PRESETS[finalUc] || {};
        const ucSigla = pubState.isNewUc ? pubState.newUcSigla : (preset.sigla || finalUc.toUpperCase());
        const ucNome = pubState.isNewUc ? pubState.newUcNome : (preset.nome || finalUc.toUpperCase());
        const ucSemestre = pubState.isNewUc ? pubState.newUcSemestre : (preset.semestre || '1.º Semestre');
        const ucCor = pubState.isNewUc ? pubState.newUcCor : (preset.cor || '#2563eb');

        pubState.submitting = true;
        pubState.error = '';
        pubState.success = null;
        render();

        try {
          const result = await window.PortalDB.publishSimulator({
            uc: finalUc,
            ucSigla,
            ucNome,
            ucSemestre,
            ucCor,
            testeFolder: formatTesteFolder(pubState.teste),
            filename: pubState.filename,
            htmlContent: pubState.htmlContent,
            overwrite: pubState.overwrite,
            meta: {
              titulo: pubState.titulo,
              teste: pubState.teste,
              unidades: pubState.unidades,
              tipo: pubState.tipo,
              autor: pubState.autor,
              numPerguntas: pubState.numPerguntas,
              storageKey: pubState.storageKey,
              suportaDarkMode: pubState.suportaDarkMode,
            },
          });

          pubState.submitting = false;
          pubState.file = null;
          pubState.htmlContent = '';
          pubState.success = result;
          ctx.showToast('Publicado no GitHub com sucesso ✓');
          if (typeof ctx.onPublished === 'function') {
            ctx.onPublished(result);
          }
          render();
        } catch (err) {
          pubState.submitting = false;
          pubState.error = err.message || 'Erro ao publicar simulador.';
          render();
        }
      });
    }

    render();
  }

  window.PortalPublisher = {
    mountPublisher,
    parseSimulatorHtml,
  };
})();
