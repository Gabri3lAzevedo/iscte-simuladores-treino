(function () {
  'use strict';

  const BUCKET = 'materials';
  const MAX_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB

  const ALLOWED_EXTS = {
    powerpoint: ['pdf', 'pptx', 'ppt', 'odp', 'docx', 'doc', 'odt', 'rtf'],
    resumos: ['pdf', 'html', 'htm', 'docx', 'doc', 'odt', 'rtf'],
    testes: ['pdf', 'docx', 'doc', 'odt', 'rtf'],
    exame: ['pdf', 'docx', 'doc', 'odt', 'rtf'],
  };

  const SELECT_WITH_AUTHOR = 'id, course_id, section, grupo, titulo, filename, file_ext, mime_type, size_bytes, storage_path, uploaded_by, author_name, created_at';
  const SELECT_LEGACY = 'id, course_id, section, grupo, titulo, filename, file_ext, mime_type, size_bytes, storage_path, uploaded_by, created_at';

  let supportsAuthorColumn = true;
  let supportsVotesTable = true;

  const U = window.PortalUtils || {};
  const escapeHtml = U.escapeHtml || function (v) { return String(v == null ? '' : v); };
  const safeGet = U.safeGet || function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const safeSet = U.safeSet || function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };

  function getExt(filename) {
    const m = String(filename || '').toLowerCase().match(/\.([a-z0-9]+)$/);
    return m ? m[1] : '';
  }

  function sanitizeStorageName(rawName) {
    const ext = getExt(rawName) || 'bin';
    const stem = String(rawName || 'ficheiro').replace(/\.[^.]+$/, '');
    const clean = stem
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .replace(/^[_.-]+|[_.-]+$/g, '')
      .replace(/_{2,}/g, '_')
      .slice(0, 80);
    return `${clean || 'ficheiro'}.${ext}`;
  }

  function cleanDisplayTitle(rawName) {
    const stem = String(rawName || '').replace(/\.[^.]+$/, '').trim();
    const numPrefix = stem.match(/^(\d+)[_\-\s]+(.+)$/);
    if (numPrefix) {
      const rest = numPrefix[2].replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
      return `${numPrefix[1]} · ${rest}`;
    }
    return stem.replace(/_/g, ' ').replace(/\s+/g, ' ').trim() || rawName;
  }

  function formatBytes(bytes) {
    if (typeof bytes !== 'number' || !isFinite(bytes) || bytes <= 0) return '—';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.', ',')} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2).replace('.', ',')} MB`;
  }

  const formatDatePt = U.formatDatePt;

  function getExtBadgeInfo(ext) {
    const e = String(ext || '').toLowerCase();
    if (e === 'pdf') return { label: 'PDF', cls: 'badge-ext-pdf' };
    if (e === 'pptx' || e === 'ppt' || e === 'odp') return { label: e.toUpperCase(), cls: 'badge-ext-ppt' };
    if (e === 'docx' || e === 'doc' || e === 'odt' || e === 'rtf') return { label: e.toUpperCase(), cls: 'badge-ext-doc' };
    if (e === 'html' || e === 'htm') return { label: 'HTML', cls: 'badge-ext-html' };
    return { label: e.toUpperCase() || 'DOC', cls: 'badge-tipo-oficial' };
  }

  function guessMimeType(ext, fileType) {
    if (fileType && fileType !== 'application/octet-stream') return fileType;
    if (ext === 'pdf') return 'application/pdf';
    if (ext === 'pptx') return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
    if (ext === 'ppt') return 'application/vnd.ms-powerpoint';
    if (ext === 'odp') return 'application/vnd.oasis.opendocument.presentation';
    if (ext === 'docx') return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    if (ext === 'doc') return 'application/msword';
    if (ext === 'odt') return 'application/vnd.oasis.opendocument.text';
    if (ext === 'rtf') return 'application/rtf';
    if (ext === 'html' || ext === 'htm') return 'text/html';
    return 'application/octet-stream';
  }

  async function fetchMaterialVotes() {
    if (!window.PortalDB || !supportsVotesTable) return [];
    const { data, error } = await window.PortalDB.client
      .from('material_votes')
      .select('material_id, user_id');
    if (error) {
      if (/material_votes|does not exist|schema cache/i.test(error.message || '')) {
        supportsVotesTable = false;
        return [];
      }
      console.warn('Aviso ao carregar votos de materiais:', error.message);
      return [];
    }
    return Array.isArray(data) ? data : [];
  }

  async function toggleMaterialVote(materialId, userId, currentlyVoted) {
    if (!window.PortalDB || !userId || !materialId) return false;
    if (!supportsVotesTable) {
      throw new Error('Executa "supabase/sql/fase6_extras_v25.sql" no Supabase para ativar o botão Útil 👍.');
    }
    const client = window.PortalDB.client;
    if (currentlyVoted) {
      const { error } = await client
        .from('material_votes')
        .delete()
        .eq('material_id', materialId)
        .eq('user_id', userId);
      if (error) throw error;
      return false;
    }
    const { error } = await client
      .from('material_votes')
      .upsert({ material_id: materialId, user_id: userId }, { onConflict: 'material_id,user_id', ignoreDuplicates: true });
    if (error) {
      if (/material_votes|does not exist|schema cache/i.test(error.message || '')) {
        supportsVotesTable = false;
        throw new Error('Executa "supabase/sql/fase6_extras_v25.sql" no Supabase para ativar o botão Útil 👍.');
      }
      throw error;
    }
    return true;
  }

  async function fetchAllMaterials() {
    if (!window.PortalDB) return [];
    const client = window.PortalDB.client;

    const first = await client
      .from('materials')
      .select(supportsAuthorColumn ? SELECT_WITH_AUTHOR : SELECT_LEGACY)
      .order('created_at', { ascending: true });

    if (!first.error) {
      return Array.isArray(first.data) ? first.data : [];
    }

    // Fallback seguro se fase3a_materiais_colaborativos.sql ainda não foi executada no Supabase
    if (/author_name/i.test(first.error.message || '')) {
      supportsAuthorColumn = false;
      console.warn('Coluna author_name ainda não existe em public.materials. Executa supabase/sql/fase3a_materiais_colaborativos.sql no Supabase.');
      const fallback = await client
        .from('materials')
        .select(SELECT_LEGACY)
        .order('created_at', { ascending: true });
      if (fallback.error) throw fallback.error;
      return Array.isArray(fallback.data) ? fallback.data : [];
    }

    if (/relation .* does not exist|could not find the table/i.test(first.error.message || '')) {
      console.warn('Tabela public.materials ainda não criada no Supabase.');
      return [];
    }
    throw first.error;
  }

  async function uploadSingleMaterial({ file, courseId, section, grupo, titulo, userId, authorName }) {
    const ext = getExt(file.name);
    const allowed = ALLOWED_EXTS[section] || [];
    if (!allowed.includes(ext)) {
      const secLblMap = { powerpoint: 'PowerPoint', resumos: 'Resumos', testes: 'Testes de Treino', exame: 'Exame Final de Treino' };
      throw new Error(`Formato ".${ext || '?'}" não permitido em ${secLblMap[section] || section}.`);
    }
    if (file.size > MAX_SIZE_BYTES) {
      throw new Error(`"${file.name}" excede o limite de 50 MB.`);
    }

    const client = window.PortalDB.client;
    const rand = Math.random().toString(36).slice(2, 8);
    const safeName = sanitizeStorageName(file.name);
    const storagePath = `${courseId}/${section}/${Date.now()}_${rand}_${safeName}`;
    const mimeType = guessMimeType(ext, file.type);

    const { error: uploadErr } = await client.storage
      .from(BUCKET)
      .upload(storagePath, file, {
        contentType: mimeType,
        upsert: false,
      });

    if (uploadErr) {
      throw new Error(`Upload falhou (${file.name}): ${uploadErr.message}`);
    }

    const payload = {
      course_id: courseId,
      section,
      grupo: String(grupo || 'Geral').trim() || 'Geral',
      titulo: String(titulo || cleanDisplayTitle(file.name)).trim(),
      filename: file.name,
      file_ext: ext,
      mime_type: mimeType,
      size_bytes: file.size || 0,
      storage_path: storagePath,
      uploaded_by: userId || null,
    };
    if (supportsAuthorColumn && authorName) {
      payload.author_name = authorName;
    }

    const { data: row, error: dbErr } = await client
      .from('materials')
      .insert(payload)
      .select(supportsAuthorColumn ? SELECT_WITH_AUTHOR : SELECT_LEGACY)
      .single();

    if (dbErr) {
      await client.storage.from(BUCKET).remove([storagePath]);
      throw new Error(`Erro ao registar "${file.name}": ${dbErr.message}`);
    }

    return row;
  }

  async function updateMaterialMeta(id, patch) {
    const payload = {
      titulo: String(patch.titulo || '').trim(),
      grupo: String(patch.grupo || 'Geral').trim() || 'Geral',
    };
    if (typeof patch.course_id === 'string' && patch.course_id.trim()) {
      payload.course_id = patch.course_id.trim();
    }
    if (supportsAuthorColumn && typeof patch.author_name === 'string' && patch.author_name.trim()) {
      payload.author_name = patch.author_name.trim();
    }
    if (patch.uploaded_by !== undefined) {
      payload.uploaded_by = patch.uploaded_by || null;
    }
    const { data, error } = await window.PortalDB.client
      .from('materials')
      .update(payload)
      .eq('id', id)
      .select(supportsAuthorColumn ? SELECT_WITH_AUTHOR : SELECT_LEGACY)
      .single();
    if (error) throw error;
    return data;
  }

  async function deleteMaterial(item) {
    const client = window.PortalDB.client;
    if (item.storage_path) {
      const { error: stErr } = await client.storage.from(BUCKET).remove([item.storage_path]);
      if (stErr && !/not found|no such/i.test(stErr.message || '')) {
        throw new Error('Não foi possível apagar o ficheiro no Storage: ' + stErr.message);
      }
    }
    const { error: dbErr } = await client
      .from('materials')
      .delete()
      .eq('id', item.id);
    if (dbErr) throw dbErr;
  }

  async function downloadMaterialFile(item, showToast) {
    try {
      const fname = item.filename || `${item.titulo}.${item.file_ext}`;
      if (showToast) showToast(`A preparar "${fname}"...`);
      const { data: signed, error: signErr } = await window.PortalDB.client.storage
        .from(BUCKET)
        .createSignedUrl(item.storage_path, 60, { download: fname });
      if (!signErr && signed && signed.signedUrl) {
        const a = document.createElement('a');
        a.href = signed.signedUrl;
        a.download = fname;
        a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        return;
      }
      const { data: blob, error } = await window.PortalDB.client.storage
        .from(BUCKET)
        .download(item.storage_path);
      if (error || !blob) throw error || signErr || new Error('Ficheiro indisponível.');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fname;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
    } catch (err) {
      if (showToast) showToast(err.message || 'Erro ao descarregar ficheiro.');
    }
  }

  function renderMaterialsSection(container, ctx) {
    // ctx: { course, section, items, isAdmin, userId, authorName, onChange, showToast }
    const allowed = ALLOWED_EXTS[ctx.section] || ['pdf'];
    const acceptAttr = allowed.map(function (e) { return '.' + e; }).join(',');
    const sectionName = ctx.section === 'powerpoint' ? 'PowerPoint' : 'Resumos';
    const formatHint = ctx.section === 'powerpoint' ? 'PDF, PPTX, PPT ou Word (.docx/.doc/.odt)' : 'PDF, HTML ou Word (.docx/.doc/.odt/.rtf)';
    const canUpload = Boolean(ctx.userId);

    const defaultDir = window.PortalPrefs && window.PortalPrefs.loadPrefs().defaultOrder === 'desc' ? 'desc' : 'asc';
    const localState = {
      search: '',
      orderDir: defaultDir,
      onlyFavs: false,
      onlyUnseen: false,
      sortByVotes: false,
      queue: [], // { file, titulo, ext }
      batchGrupo: '',
      uploading: false,
      progressDone: 0,
      progressTotal: 0,
      error: '',
    };

    const favSet = ctx.matFavorites instanceof Set ? ctx.matFavorites : new Set();
    const seenSet = ctx.matSeen instanceof Set ? ctx.matSeen : new Set();
    const votesList = Array.isArray(ctx.materialVotes) ? ctx.materialVotes : [];
    const votesByMat = new Map();
    const myVotes = new Set();
    for (let vi = 0; vi < votesList.length; vi++) {
      const v = votesList[vi];
      votesByMat.set(v.material_id, (votesByMat.get(v.material_id) || 0) + 1);
      if (ctx.userId && v.user_id === ctx.userId) myVotes.add(v.material_id);
    }

    function getExistingGroups() {
      const set = new Set();
      for (let i = 0; i < ctx.items.length; i++) {
        if (ctx.items[i].grupo) set.add(ctx.items[i].grupo);
      }
      return Array.from(set);
    }

    function addFilesToQueue(fileList) {
      const arr = Array.from(fileList || []);
      const rejected = [];
      const accepted = [];

      for (let i = 0; i < arr.length; i++) {
        const f = arr[i];
        const ext = getExt(f.name);
        if (!allowed.includes(ext)) {
          rejected.push(f.name);
        } else if (f.size > MAX_SIZE_BYTES) {
          rejected.push(`${f.name} (>50 MB)`);
        } else {
          accepted.push({
            file: f,
            titulo: cleanDisplayTitle(f.name),
            ext,
          });
        }
      }

      accepted.sort(function (a, b) {
        return a.file.name.localeCompare(b.file.name, 'pt', { numeric: true, sensitivity: 'base' });
      });

      const dupes = [];
      for (let i = 0; i < accepted.length; i++) {
        const f = accepted[i].file;
        const alreadyInCourse = ctx.items.some(function (m) {
          return String(m.filename || '').toLowerCase() === f.name.toLowerCase() && Number(m.size_bytes) === Number(f.size);
        });
        if (alreadyInCourse) dupes.push(f.name);
      }
      localState.queue = localState.queue.concat(accepted);
      const notes = [];
      if (rejected.length) {
        notes.push(`Ignorados (apenas ${formatHint}, máx. 50 MB): ${rejected.slice(0, 4).join(', ')}${rejected.length > 4 ? '...' : ''}`);
      }
      if (dupes.length) {
        notes.push(`Aviso: já existe ficheiro igual nesta secção (${dupes.slice(0, 3).join(', ')}). Confirma antes de carregar.`);
      }
      localState.error = notes.join(' · ');
      render();
    }

    async function runBatchUpload() {
      if (!localState.queue.length || localState.uploading) return;
      const grupoInput = container.querySelector('#mat-batch-grupo');
      const grupo = (grupoInput ? grupoInput.value.trim() : localState.batchGrupo.trim()) || 'Geral';
      localState.batchGrupo = grupo;

      container.querySelectorAll('.mat-queue-title').forEach(function (inp) {
        const idx = parseInt(inp.getAttribute('data-qidx'), 10);
        if (!isNaN(idx) && localState.queue[idx]) {
          localState.queue[idx].titulo = inp.value.trim() || localState.queue[idx].titulo;
        }
      });

      localState.uploading = true;
      localState.progressDone = 0;
      localState.progressTotal = localState.queue.length;
      localState.error = '';
      render();

      const failed = [];
      const uploadedRows = [];

      for (let i = 0; i < localState.queue.length; i++) {
        const item = localState.queue[i];
        try {
          const row = await uploadSingleMaterial({
            file: item.file,
            courseId: ctx.course.id,
            section: ctx.section,
            grupo,
            titulo: item.titulo,
            userId: ctx.userId,
            authorName: ctx.authorName,
          });
          uploadedRows.push(row);
        } catch (err) {
          failed.push(`${item.file.name}: ${err.message}`);
        }
        localState.progressDone = i + 1;
        const bar = container.querySelector('#mat-upload-bar');
        const lbl = container.querySelector('#mat-upload-label');
        if (bar) bar.style.width = `${Math.round((localState.progressDone / localState.progressTotal) * 100)}%`;
        if (lbl) lbl.textContent = `A carregar ${localState.progressDone} de ${localState.progressTotal}...`;
      }

      localState.uploading = false;
      localState.queue = [];
      if (failed.length) {
        localState.error = `Alguns ficheiros falharam: ${failed.join(' | ')}`;
      }
      if (uploadedRows.length) {
        ctx.showToast(
          uploadedRows.length === 1
            ? '1 ficheiro carregado ✓'
            : `${uploadedRows.length} ficheiros carregados ✓`
        );
        ctx.onChange({ type: 'added', rows: uploadedRows });
      } else {
        render();
      }
    }

    function renderListOnly() {
      const listHost = container.querySelector('#mat-list-host');
      if (!listHost) return;

      const q = localState.search.trim().toLowerCase();
      const filtered = ctx.items.filter(function (item) {
        if (localState.onlyFavs && !favSet.has(String(item.id))) return false;
        if (localState.onlyUnseen && seenSet.has(String(item.id))) return false;
        if (!q) return true;
        return `${item.titulo} ${item.filename} ${item.grupo} ${item.file_ext} ${item.author_name || ''}`.toLowerCase().includes(q);
      });

      if (ctx.items.length === 0) {
        listHost.innerHTML = `
          <div class="empty-state empty-state-soon">
            <div class="empty-icon" aria-hidden="true"><svg class="icon" aria-hidden="true"><use href="${ctx.section === 'powerpoint' ? '#i-slides' : '#i-notes'}"></use></svg></div>
            <h2>Sem ${sectionName.toLowerCase()} em ${escapeHtml(ctx.course.sigla)}</h2>
            <p>Arrasta ficheiros (${formatHint}) para a zona acima para partilhares com a turma.</p>
          </div>
        `;
        return;
      }

      if (filtered.length === 0) {
        let emptyHeading = 'Nenhum ficheiro encontrado';
        let emptyDesc = `Nenhum resultado corresponde a "${escapeHtml(localState.search)}".`;
        if (!q) {
          if (localState.onlyFavs && localState.onlyUnseen) {
            emptyHeading = 'Sem materiais fixados por ver';
            emptyDesc = 'Não há ficheiros fixados que ainda estejam marcados como por ver.';
          } else if (localState.onlyFavs) {
            emptyHeading = 'Sem materiais fixados';
            emptyDesc = 'Clica na estrela (☆) junto a qualquer ficheiro para o fixar aqui.';
          } else if (localState.onlyUnseen) {
            emptyHeading = 'Tudo visto nesta secção ✓';
            emptyDesc = 'Já marcaste todos os materiais desta secção como vistos.';
          }
        }
        listHost.innerHTML = `
          <div class="empty-state">
            <div class="empty-icon" aria-hidden="true"><svg class="icon" aria-hidden="true"><use href="#i-search"></use></svg></div>
            <h3>${emptyHeading}</h3>
            <p>${emptyDesc}</p>
          </div>
        `;
        return;
      }

      const groupsMap = new Map();
      for (let i = 0; i < filtered.length; i++) {
        const it = filtered[i];
        const g = it.grupo || 'Geral';
        if (!groupsMap.has(g)) groupsMap.set(g, []);
        groupsMap.get(g).push(it);
      }

      const dir = localState.orderDir === 'desc' ? -1 : 1;
      const groups = Array.from(groupsMap.entries()).sort(function (a, b) {
        if (a[0] === 'Geral') return -1;
        if (b[0] === 'Geral') return 1;
        return a[0].localeCompare(b[0], 'pt', { numeric: true, sensitivity: 'base' }) * dir;
      });

      const existingDetails = listHost.querySelectorAll('details.test-accordion[data-group-key]');
      let preservedOpen = null;
      if (existingDetails.length > 0) {
        preservedOpen = new Set();
        existingDetails.forEach(function (d) {
          if (d.open) preservedOpen.add(d.getAttribute('data-group-key'));
        });
      }

      // Identificar o material mais votado da secção (se tiver >= 1 voto)
      let topVotedId = null;
      let maxVotes = 0;
      for (let i = 0; i < ctx.items.length; i++) {
        const vc = votesByMat.get(ctx.items[i].id) || 0;
        if (vc > maxVotes) {
          maxVotes = vc;
          topVotedId = ctx.items[i].id;
        }
      }

      const accMode = (window.PortalPrefs && window.PortalPrefs.loadPrefs().accordionMode) || 'first';
      const expandAll = Boolean(q || localState.onlyFavs || localState.onlyUnseen);

      let html = '<div class="simulators-sections">';
      for (let g = 0; g < groups.length; g++) {
        const groupName = groups[g][0];
        const items = groups[g][1].slice().sort(function (a, b) {
          if (localState.sortByVotes) {
            const diff = (votesByMat.get(b.id) || 0) - (votesByMat.get(a.id) || 0);
            if (diff !== 0) return diff;
          }
          return a.titulo.localeCompare(b.titulo, 'pt', { numeric: true, sensitivity: 'base' }) * dir;
        });

        const isGroupOpen = expandAll
          ? true
          : (preservedOpen !== null
            ? preservedOpen.has(groupName)
            : (accMode === 'all' || (accMode === 'first' && g === 0)));

        html += `
          <details class="test-accordion" data-group-key="${escapeHtml(groupName)}" ${isGroupOpen ? 'open' : ''}>
            <summary class="test-accordion-summary">
              <div class="test-summary-left">
                <span class="test-chevron" aria-hidden="true">▶</span>
                <h3 class="test-summary-title">${escapeHtml(groupName)}</h3>
              </div>
              <div class="test-summary-right">
                <span class="test-summary-count">${items.length} ${items.length === 1 ? 'ficheiro' : 'ficheiros'}</span>
              </div>
            </summary>
            <div class="test-accordion-body">
              <div class="simulators-list">
                ${items.map(function (it) {
                  const badge = getExtBadgeInfo(it.file_ext);
                  const openUrl = `material.html?id=${encodeURIComponent(it.id)}`;
                  const isOwner = Boolean(ctx.userId && it.uploaded_by && it.uploaded_by === ctx.userId);
                  const canManage = Boolean(ctx.isAdmin || isOwner);
                  const isFav = favSet.has(String(it.id));
                  const isSeen = seenSet.has(String(it.id));
                  const voteCount = votesByMat.get(it.id) || 0;
                  const isVoted = myVotes.has(it.id);
                  return `
                    <article class="mat-row ${isSeen ? 'is-seen' : ''}" draggable="true" data-item-id="${escapeHtml(it.id)}" data-ref-type="${escapeHtml(ctx.section)}" data-ref-course="${escapeHtml(ctx.course.id)}" data-ref-sigla="${escapeHtml(ctx.course.sigla)}" data-ref-section="${escapeHtml(ctx.section)}" data-ref-title="${escapeHtml(it.titulo)}" title="Podes arrastar este ficheiro para o Chat">
                      <div class="mat-row-lead">
                        <button type="button" class="star-btn ${isFav ? 'is-fav' : ''}" data-mat-fav="${escapeHtml(it.id)}" aria-label="${isFav ? 'Remover dos fixados' : 'Fixar material'}" title="${isFav ? 'Remover dos fixados' : 'Fixar material'}">${isFav ? '★' : '☆'}</button>
                        <div class="mat-row-main">
                          <div class="sim-row-header">
                            <span class="badge ${badge.cls}">${escapeHtml(badge.label)}</span>
                            <h3 class="sim-row-title">${escapeHtml(it.titulo)}</h3>
                          </div>
                          <div class="sim-meta">
                            <span>${escapeHtml(formatBytes(it.size_bytes))}</span>
                            <span>${escapeHtml(formatDatePt(it.created_at))}</span>
                            ${it.author_name ? `<span>por ${escapeHtml(it.author_name)}</span>` : ''}
                            ${topVotedId && it.id === topVotedId && maxVotes > 0 ? '<span class="mat-top-badge">🏆 Mais útil</span>' : ''}
                            ${isSeen ? '<span class="mat-seen-tag">✓ Visto</span>' : ''}
                          </div>
                        </div>
                      </div>
                      <div class="mat-row-actions">
                        <a class="btn btn-primary btn-sm" data-mat-open="${escapeHtml(it.id)}" href="${escapeHtml(openUrl)}"${window.PortalPWA && window.PortalPWA.isStandalone() ? '' : ' target="_blank" rel="noopener"'}>Abrir</a>
                        <button type="button" class="mat-seen-btn ${isSeen ? 'is-seen' : ''}" data-mat-seen="${escapeHtml(it.id)}" aria-pressed="${isSeen ? 'true' : 'false'}" title="${isSeen ? 'Marcar como por ver' : 'Marcar como visto'}" aria-label="Marcar como visto">✓</button>
                        ${supportsVotesTable ? `<button type="button" class="mat-vote-btn ${isVoted ? 'is-voted' : ''}" data-mat-vote="${escapeHtml(it.id)}" aria-pressed="${isVoted ? 'true' : 'false'}" title="${isVoted ? 'Remover voto Útil' : 'Marcar como Útil'}">👍 <span>${voteCount}</span></button>` : ''}
                        <button type="button" class="icon-btn row-chat-btn" data-mat-chat="${escapeHtml(it.id)}" title="Enviar no Chat" aria-label="Enviar no Chat">
                          <svg class="icon" aria-hidden="true"><use href="#i-chat"></use></svg>
                        </button>
                        <button type="button" class="icon-btn row-link-btn" data-mat-copy-link="${escapeHtml(it.id)}" title="Copiar link direto" aria-label="Copiar link direto">
                          <svg class="icon" aria-hidden="true"><use href="#i-link"></use></svg>
                        </button>
                        <button type="button" class="icon-btn" data-mat-download="${escapeHtml(it.id)}" title="Descarregar ${escapeHtml(it.filename)}" aria-label="Descarregar">
                          <svg class="icon" aria-hidden="true"><use href="#i-download"></use></svg>
                        </button>
                        ${canManage ? `
                          <button type="button" class="btn btn-outline btn-xs btn-row-action" data-mat-edit="${escapeHtml(it.id)}" title="Editar título ou grupo" aria-label="Editar"><svg class="icon" aria-hidden="true"><use href="#i-edit"></use></svg><span class="action-label">Editar</span></button>
                          <button type="button" class="btn btn-danger-outline btn-xs btn-row-action" data-mat-delete="${escapeHtml(it.id)}" title="Apagar ficheiro" aria-label="Apagar"><svg class="icon" aria-hidden="true"><use href="#i-trash"></use></svg><span class="action-label">Apagar</span></button>
                        ` : ''}
                      </div>
                    </article>
                  `;
                }).join('')}
              </div>
            </div>
          </details>
        `;
      }
      html += '</div>';
      listHost.innerHTML = html;
    }

    function render() {
      const existingGroups = getExistingGroups();
      const groupSuggestions = Array.from(new Set(['Geral', 'Aulas', 'Teste 1', 'Teste 2', 'Teste 3', 'Exame'].concat(existingGroups)));
      const useCompactDropzone = ctx.items.length > 0 && localState.queue.length === 0;

      container.innerHTML = `
        <div class="workspace-stack">
          ${canUpload ? `
            <div class="mat-uploader">
              <div id="mat-dropzone" class="dropzone ${useCompactDropzone ? 'mat-dropzone-compact' : 'mat-dropzone'}" tabindex="0" role="button" aria-label="Carregar ficheiros de ${sectionName}">
                <div class="dropzone-icon" aria-hidden="true">📂</div>
                <div class="dropzone-copy">
                  <p class="dropzone-title">Arrasta ${sectionName.toLowerCase()} (${formatHint}) para aqui ou clica para carregar</p>
                  <p class="dropzone-sub">Partilhado com a turma em ${escapeHtml(ctx.course.sigla)} como <strong>${escapeHtml(ctx.authorName || 'Estudante')}</strong> · Máx. 50 MB por ficheiro</p>
                </div>
                <input id="mat-file-input" type="file" accept="${acceptAttr}" multiple class="hidden">
              </div>

              ${localState.error ? `<p class="form-error">${escapeHtml(localState.error)}</p>` : ''}

              ${localState.queue.length > 0 ? `
                <div class="mat-queue-box">
                  <div class="mat-queue-head">
                    <strong>${localState.queue.length} ${localState.queue.length === 1 ? 'ficheiro pronto' : 'ficheiros prontos'} para carregar</strong>
                    <button id="mat-queue-clear" type="button" class="btn btn-ghost btn-xs" ${localState.uploading ? 'disabled' : ''}>Limpar fila</button>
                  </div>

                  <div class="mat-batch-controls">
                    <div class="form-field">
                      <label for="mat-batch-grupo">Grupo / Pasta (aplicado a todos os ficheiros da fila)</label>
                      <input id="mat-batch-grupo" type="text" list="mat-group-list" class="control-input" value="${escapeHtml(localState.batchGrupo || 'Geral')}" placeholder="Ex.: Aulas 1–11, Teste 3, Geral..." ${localState.uploading ? 'disabled' : ''}>
                      <datalist id="mat-group-list">
                        ${groupSuggestions.map(function (g) { return `<option value="${escapeHtml(g)}"></option>`; }).join('')}
                      </datalist>
                    </div>
                  </div>

                  <div class="mat-queue-list">
                    ${localState.queue.map(function (qItem, idx) {
                      const badge = getExtBadgeInfo(qItem.ext);
                      return `
                        <div class="mat-queue-item">
                          <span class="badge ${badge.cls}">${escapeHtml(badge.label)}</span>
                          <input type="text" class="control-input mat-queue-title" data-qidx="${idx}" value="${escapeHtml(qItem.titulo)}" ${localState.uploading ? 'disabled' : ''}>
                          <span class="mat-queue-size">${escapeHtml(formatBytes(qItem.file.size))}</span>
                          <button type="button" class="icon-btn icon-btn-subtle" data-qremove="${idx}" aria-label="Remover da fila" ${localState.uploading ? 'disabled' : ''}>✕</button>
                        </div>
                      `;
                    }).join('')}
                  </div>

                  ${localState.uploading ? `
                    <div class="mat-upload-progress">
                      <span id="mat-upload-label" class="field-hint">A carregar ${localState.progressDone} de ${localState.progressTotal}...</span>
                      <div class="progress-track">
                        <div id="mat-upload-bar" class="progress-fill perf-neutral" style="width:${Math.round((localState.progressDone / Math.max(1, localState.progressTotal)) * 100)}%;"></div>
                      </div>
                    </div>
                  ` : ''}

                  <div class="publish-actions">
                    <button id="mat-upload-submit" type="button" class="btn btn-primary" ${localState.uploading ? 'disabled' : ''}>
                      ${localState.uploading ? 'A carregar...' : `Carregar ${localState.queue.length} ${localState.queue.length === 1 ? 'ficheiro' : 'ficheiros'}`}
                    </button>
                  </div>
                </div>
              ` : ''}
            </div>
          ` : ''}

          ${ctx.items.length > 0 ? `
            <div class="controls-bar">
              <div class="search-wrap">
                <label for="mat-search-input" class="sr-only">Pesquisar ficheiros</label>
                <svg class="icon search-icon" aria-hidden="true"><use href="#i-search"></use></svg>
                <input id="mat-search-input" type="search" class="control-input" value="${escapeHtml(localState.search)}" placeholder="Pesquisar em ${sectionName} por título, grupo ou autor..." autocomplete="off">
              </div>
              <div class="controls-right">
                <button id="mat-order-toggle" type="button" class="btn btn-outline btn-order-dir" aria-pressed="${localState.orderDir === 'desc' ? 'true' : 'false'}" title="Inverter ordem dos grupos e ficheiros">
                  <svg class="icon" aria-hidden="true"><use href="#i-sort-dir"></use></svg>
                  <span id="mat-order-label">${localState.orderDir === 'desc' ? 'Mais recente' : 'Mais antigo'}</span>
                </button>
                <button id="mat-favs-toggle" type="button" class="btn btn-toggle ${localState.onlyFavs ? 'active' : ''}" aria-pressed="${localState.onlyFavs ? 'true' : 'false'}">★ Fixados</button>
                <button id="mat-unseen-toggle" type="button" class="btn btn-toggle ${localState.onlyUnseen ? 'active' : ''}" aria-pressed="${localState.onlyUnseen ? 'true' : 'false'}">Por ver</button>
                ${supportsVotesTable ? `<button id="mat-votes-sort" type="button" class="btn btn-toggle ${localState.sortByVotes ? 'active' : ''}" aria-pressed="${localState.sortByVotes ? 'true' : 'false'}" title="Ordenar pelos mais votados como Útil">👍 Mais úteis</button>` : ''}
              </div>
            </div>
          ` : ''}

          <div id="mat-list-host"></div>
        </div>
      `;

      renderListOnly();

      const searchInput = container.querySelector('#mat-search-input');
      let matSearchTimer = null;
      if (searchInput) {
        searchInput.addEventListener('input', function (e) {
          localState.search = e.target.value;
          if (matSearchTimer) clearTimeout(matSearchTimer);
          matSearchTimer = setTimeout(renderListOnly, 140);
        });
      }

      const matOrderBtn = container.querySelector('#mat-order-toggle');
      if (matOrderBtn) {
        matOrderBtn.addEventListener('click', function () {
          localState.orderDir = localState.orderDir === 'desc' ? 'asc' : 'desc';
          matOrderBtn.setAttribute('aria-pressed', localState.orderDir === 'desc' ? 'true' : 'false');
          const lbl = container.querySelector('#mat-order-label');
          if (lbl) lbl.textContent = localState.orderDir === 'desc' ? 'Mais recente' : 'Mais antigo';
          renderListOnly();
        });
      }

      const matFavsBtn = container.querySelector('#mat-favs-toggle');
      if (matFavsBtn) {
        matFavsBtn.addEventListener('click', function () {
          localState.onlyFavs = !localState.onlyFavs;
          matFavsBtn.classList.toggle('active', localState.onlyFavs);
          matFavsBtn.setAttribute('aria-pressed', localState.onlyFavs ? 'true' : 'false');
          renderListOnly();
        });
      }

      const matUnseenBtn = container.querySelector('#mat-unseen-toggle');
      if (matUnseenBtn) {
        matUnseenBtn.addEventListener('click', function () {
          localState.onlyUnseen = !localState.onlyUnseen;
          matUnseenBtn.classList.toggle('active', localState.onlyUnseen);
          matUnseenBtn.setAttribute('aria-pressed', localState.onlyUnseen ? 'true' : 'false');
          renderListOnly();
        });
      }

      const matVotesSortBtn = container.querySelector('#mat-votes-sort');
      if (matVotesSortBtn) {
        matVotesSortBtn.addEventListener('click', function () {
          localState.sortByVotes = !localState.sortByVotes;
          matVotesSortBtn.classList.toggle('active', localState.sortByVotes);
          matVotesSortBtn.setAttribute('aria-pressed', localState.sortByVotes ? 'true' : 'false');
          renderListOnly();
        });
      }

      const listHost = container.querySelector('#mat-list-host');
      if (listHost) {
        listHost.addEventListener('click', async function (e) {
          const openLink = e.target.closest('[data-mat-open]');
          if (openLink) {
            const id = openLink.getAttribute('data-mat-open');
            if (id && !seenSet.has(id)) {
              seenSet.add(id);
              if (typeof ctx.onToggleSeen === 'function') ctx.onToggleSeen(id, true);
              setTimeout(renderListOnly, 0);
            }
            return;
          }

          const favBtn = e.target.closest('[data-mat-fav]');
          if (favBtn) {
            e.preventDefault();
            const id = favBtn.getAttribute('data-mat-fav');
            const next = !favSet.has(id);
            if (next) favSet.add(id);
            else favSet.delete(id);
            if (typeof ctx.onToggleFav === 'function') ctx.onToggleFav(id, next);
            renderListOnly();
            return;
          }

          const seenBtn = e.target.closest('[data-mat-seen]');
          if (seenBtn) {
            e.preventDefault();
            const id = seenBtn.getAttribute('data-mat-seen');
            const next = !seenSet.has(id);
            if (next) seenSet.add(id);
            else seenSet.delete(id);
            if (typeof ctx.onToggleSeen === 'function') ctx.onToggleSeen(id, next);
            renderListOnly();
            return;
          }

          const voteBtn = e.target.closest('[data-mat-vote]');
          if (voteBtn && ctx.userId) {
            e.preventDefault();
            const id = voteBtn.getAttribute('data-mat-vote');
            const wasVoted = myVotes.has(id);
            voteBtn.disabled = true;
            try {
              const nowVoted = await toggleMaterialVote(id, ctx.userId, wasVoted);
              if (nowVoted) {
                myVotes.add(id);
                votesByMat.set(id, (votesByMat.get(id) || 0) + 1);
              } else {
                myVotes.delete(id);
                votesByMat.set(id, Math.max(0, (votesByMat.get(id) || 1) - 1));
              }
              if (typeof ctx.onVoteChange === 'function') ctx.onVoteChange(id, nowVoted);
              renderListOnly();
            } catch (err) {
              if (ctx.showToast) ctx.showToast(err.message || 'Erro ao registar voto.');
              renderListOnly();
            }
            return;
          }

          const chatBtn = e.target.closest('[data-mat-chat]');
          if (chatBtn) {
            const id = chatBtn.getAttribute('data-mat-chat');
            const found = ctx.items.find(function (x) { return x.id === id; });
            if (found && window.PortalCommunity && typeof window.PortalCommunity.attachRefToChat === 'function') {
              window.PortalCommunity.attachRefToChat({
                t: ctx.section,
                c: ctx.course.id,
                s: ctx.course.sigla,
                sec: ctx.section,
                id: found.id,
                n: found.titulo,
              });
              if (ctx.showToast) ctx.showToast(`Anexado ao chat: "${found.titulo}"`);
            }
            return;
          }

          const copyLinkBtn = e.target.closest('[data-mat-copy-link]');
          if (copyLinkBtn) {
            const id = copyLinkBtn.getAttribute('data-mat-copy-link');
            const absUrl = new URL(`material.html?id=${encodeURIComponent(id)}`, window.location.href).href;
            const ok = U.copyTextToClipboard ? await U.copyTextToClipboard(absUrl) : false;
            if (ctx.showToast) ctx.showToast(ok ? 'Link copiado ✓' : 'Não foi possível copiar o link.');
            return;
          }

          const dlBtn = e.target.closest('[data-mat-download]');
          if (dlBtn) {
            const id = dlBtn.getAttribute('data-mat-download');
            const found = ctx.items.find(function (x) { return x.id === id; });
            if (found) downloadMaterialFile(found, ctx.showToast);
            return;
          }

          const editBtn = e.target.closest('[data-mat-edit]');
          if (editBtn) {
            const id = editBtn.getAttribute('data-mat-edit');
            const found = ctx.items.find(function (x) { return x.id === id; });
            if (!found) return;
            if (typeof ctx.onEditRequest === 'function') {
              ctx.onEditRequest(found);
              return;
            }
            const novoTitulo = window.prompt('Novo título do ficheiro:', found.titulo);
            if (novoTitulo === null || !novoTitulo.trim()) return;
            const novoGrupo = window.prompt('Grupo / Pasta (ex.: Aulas 1–11, Teste 3, Geral):', found.grupo || 'Geral');
            if (novoGrupo === null) return;
            try {
              const updated = await updateMaterialMeta(found.id, {
                titulo: novoTitulo.trim(),
                grupo: novoGrupo.trim() || 'Geral',
              });
              ctx.showToast('Ficheiro atualizado ✓');
              ctx.onChange({ type: 'updated', row: updated });
            } catch (err) {
              ctx.showToast(err.message || 'Erro ao atualizar ficheiro.');
            }
            return;
          }

          const delBtn = e.target.closest('[data-mat-delete]');
          if (delBtn) {
            const id = delBtn.getAttribute('data-mat-delete');
            const found = ctx.items.find(function (x) { return x.id === id; });
            if (!found) return;
            if (!window.confirm(`Apagar permanentemente "${found.titulo}"?`)) return;
            delBtn.disabled = true;
            delBtn.setAttribute('aria-busy', 'true');
            try {
              await deleteMaterial(found);
              ctx.showToast('Ficheiro apagado ✓');
              ctx.onChange({ type: 'deleted', id: found.id });
            } catch (err) {
              ctx.showToast(err.message || 'Erro ao apagar ficheiro.');
              delBtn.disabled = false;
              delBtn.removeAttribute('aria-busy');
            }
          }
        });
      }

      const dz = container.querySelector('#mat-dropzone');
      const fileInput = container.querySelector('#mat-file-input');
      if (dz && fileInput) {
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
          if (e.dataTransfer && e.dataTransfer.files) {
            addFilesToQueue(e.dataTransfer.files);
          }
        });
        fileInput.addEventListener('change', function (e) {
          if (e.target.files) addFilesToQueue(e.target.files);
          fileInput.value = '';
        });
      }

      const batchGrupoInput = container.querySelector('#mat-batch-grupo');
      if (batchGrupoInput) {
        batchGrupoInput.addEventListener('input', function (e) {
          localState.batchGrupo = e.target.value;
        });
      }

      container.querySelectorAll('.mat-queue-title').forEach(function (inp) {
        inp.addEventListener('input', function (e) {
          const idx = parseInt(inp.getAttribute('data-qidx'), 10);
          if (!isNaN(idx) && localState.queue[idx]) {
            localState.queue[idx].titulo = e.target.value;
          }
        });
      });

      const clearBtn = container.querySelector('#mat-queue-clear');
      if (clearBtn) {
        clearBtn.addEventListener('click', function () {
          localState.queue = [];
          localState.error = '';
          render();
        });
      }

      container.querySelectorAll('[data-qremove]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const idx = parseInt(btn.getAttribute('data-qremove'), 10);
          if (!isNaN(idx)) {
            localState.queue.splice(idx, 1);
            render();
          }
        });
      });

      const submitBtn = container.querySelector('#mat-upload-submit');
      if (submitBtn) {
        submitBtn.addEventListener('click', runBatchUpload);
      }
    }

    render();
  }

  function inferDefaultPdfGroup(files, section, existingGroups) {
    if (section === 'exame') {
      const hasExame = (existingGroups || []).find(function (g) { return /exame/i.test(g); });
      return hasExame || 'Exame';
    }
    for (let i = 0; i < (files || []).length; i++) {
      const m = String(files[i].name || '').match(/teste\s*[_\-\s]*(\d+)/i);
      if (m) return `Teste ${m[1]}`;
    }
    const nonGeral = (existingGroups || []).filter(function (g) { return g && g !== 'Geral'; });
    if (nonGeral.length > 0) return nonGeral[0];
    return 'Teste 3';
  }

  function mountPdfBatchQueue(container, ctx) {
    if (!container) return null;
    const sectionName = ctx.section === 'exame' ? 'Exame Final de Treino' : 'Testes de Treino';
    const localState = {
      queue: [],
      batchGrupo: inferDefaultPdfGroup(ctx.initialFiles, ctx.section, ctx.existingGroups),
      uploading: false,
      progressDone: 0,
      progressTotal: 0,
      error: '',
    };

    function addFiles(fileList) {
      const arr = Array.from(fileList || []);
      const accepted = [];
      const rejected = [];
      for (let i = 0; i < arr.length; i++) {
        const f = arr[i];
        const ext = getExt(f.name);
        const allowedDocExts = ALLOWED_EXTS[ctx.section] || ['pdf', 'docx', 'doc', 'odt', 'rtf'];
        if (!allowedDocExts.includes(ext)) {
          rejected.push(f.name);
        } else if (f.size > MAX_SIZE_BYTES) {
          rejected.push(`${f.name} (>50 MB)`);
        } else {
          accepted.push({ file: f, titulo: cleanDisplayTitle(f.name), ext });
        }
      }
      accepted.sort(function (a, b) {
        return a.file.name.localeCompare(b.file.name, 'pt', { numeric: true, sensitivity: 'base' });
      });

      const dupes = [];
      const existing = Array.isArray(ctx.existingItems) ? ctx.existingItems : [];
      for (let i = 0; i < accepted.length; i++) {
        const f = accepted[i].file;
        const already = existing.some(function (m) {
          return String(m.filename || '').toLowerCase() === f.name.toLowerCase() && Number(m.size_bytes) === Number(f.size);
        });
        if (already) dupes.push(f.name);
      }

      if (localState.queue.length === 0 && accepted.length > 0 && !localState.batchGrupo) {
        localState.batchGrupo = inferDefaultPdfGroup(accepted.map(function (x) { return x.file; }), ctx.section, ctx.existingGroups);
      }
      localState.queue = localState.queue.concat(accepted);

      const notes = [];
      if (rejected.length) {
        notes.push(`Ignorados (apenas PDF ou Word nesta fila, máx. 50 MB): ${rejected.slice(0, 4).join(', ')}${rejected.length > 4 ? '...' : ''}`);
      }
      if (dupes.length) {
        notes.push(`Aviso: já existe ficheiro igual nesta secção (${dupes.slice(0, 3).join(', ')}).`);
      }
      localState.error = notes.join(' · ');
      render();
    }

    function clearQueue() {
      localState.queue = [];
      localState.error = '';
      container.innerHTML = '';
      container.classList.add('hidden');
      container._pdfQueueApi = null;
      if (typeof ctx.onEmpty === 'function') ctx.onEmpty();
    }

    async function runUpload() {
      if (!localState.queue.length || localState.uploading) return;
      const grupoInp = container.querySelector('#pdf-batch-grupo');
      const grupo = (grupoInp ? grupoInp.value.trim() : localState.batchGrupo.trim()) || (ctx.section === 'exame' ? 'Exame' : 'Geral');
      localState.batchGrupo = grupo;

      container.querySelectorAll('.pdf-queue-title').forEach(function (inp) {
        const idx = parseInt(inp.getAttribute('data-pqidx'), 10);
        if (!isNaN(idx) && localState.queue[idx]) {
          localState.queue[idx].titulo = inp.value.trim() || localState.queue[idx].titulo;
        }
      });

      localState.uploading = true;
      localState.progressDone = 0;
      localState.progressTotal = localState.queue.length;
      localState.error = '';
      render();

      const failed = [];
      const uploadedRows = [];
      for (let i = 0; i < localState.queue.length; i++) {
        const item = localState.queue[i];
        try {
          const row = await uploadSingleMaterial({
            file: item.file,
            courseId: ctx.course.id,
            section: ctx.section,
            grupo,
            titulo: item.titulo,
            userId: ctx.userId,
            authorName: ctx.authorName,
          });
          uploadedRows.push(row);
        } catch (err) {
          let msg = (err && err.message) || 'Erro ao carregar.';
          if (/materials_section_check|check constraint/i.test(msg)) {
            msg = 'Executa "supabase/sql/fase8_pdf_testes_exames_v32.sql" no Supabase SQL Editor para permitir PDFs em Testes/Exames.';
          }
          failed.push(`${item.file.name}: ${msg}`);
        }
        localState.progressDone = i + 1;
        const bar = container.querySelector('#pdf-upload-bar');
        const lbl = container.querySelector('#pdf-upload-label');
        if (bar) bar.style.width = `${Math.round((localState.progressDone / localState.progressTotal) * 100)}%`;
        if (lbl) lbl.textContent = `A carregar ${localState.progressDone} de ${localState.progressTotal}...`;
      }

      localState.uploading = false;
      if (uploadedRows.length > 0 && typeof ctx.onUploaded === 'function') {
        ctx.onUploaded(uploadedRows, grupo);
      }
      if (failed.length > 0) {
        localState.queue = [];
        localState.error = failed.join(' | ');
        render();
      } else {
        clearQueue();
      }
    }

    function render() {
      if (localState.queue.length === 0 && !localState.error) {
        clearQueue();
        return;
      }
      container.classList.remove('hidden');
      const defaults = ctx.section === 'exame'
        ? ['Exame', 'Exame 1.ª Época', 'Exame Recurso', 'Soluções', 'Geral']
        : ['Teste 3', 'Teste 2', 'Teste 1', 'Teste 3 · Soluções', 'Soluções', 'Geral'];
      const suggestions = Array.from(new Set(defaults.concat(ctx.existingGroups || [])));

      container.innerHTML = `
        <div class="mat-queue-box">
          <div class="mat-queue-head">
            <strong>${localState.queue.length} ${localState.queue.length === 1 ? 'ficha pronta' : 'fichas prontas'} para ${escapeHtml(ctx.course.sigla)} · ${escapeHtml(sectionName)}</strong>
            <button id="pdf-queue-clear" type="button" class="btn btn-ghost btn-xs" ${localState.uploading ? 'disabled' : ''}>Limpar fila</button>
          </div>

          ${localState.error ? `<p class="form-error">${escapeHtml(localState.error)}</p>` : ''}

          ${localState.queue.length > 0 ? `
            <div class="mat-batch-controls">
              <div class="form-field">
                <label for="pdf-batch-grupo">Teste / Pasta (agrupa junto aos simuladores do mesmo nome)</label>
                <input id="pdf-batch-grupo" type="text" list="pdf-group-list" class="control-input" value="${escapeHtml(localState.batchGrupo)}" placeholder="${ctx.section === 'exame' ? 'Ex.: Exame, Exame 1.ª Época, Soluções...' : 'Ex.: Teste 3, Teste 3 · Soluções, Geral...'}" ${localState.uploading ? 'disabled' : ''}>
                <datalist id="pdf-group-list">
                  ${suggestions.map(function (g) { return `<option value="${escapeHtml(g)}"></option>`; }).join('')}
                </datalist>
              </div>
            </div>

            <div class="mat-queue-list">
              ${localState.queue.map(function (qItem, idx) {
                const qBadge = getExtBadgeInfo(qItem.ext);
                return `
                  <div class="mat-queue-item">
                    <span class="badge ${qBadge.cls}">${escapeHtml(qBadge.label)}</span>
                    <input type="text" class="control-input pdf-queue-title" data-pqidx="${idx}" value="${escapeHtml(qItem.titulo)}" ${localState.uploading ? 'disabled' : ''}>
                    <span class="mat-queue-size">${escapeHtml(formatBytes(qItem.file.size))}</span>
                    <button type="button" class="icon-btn icon-btn-subtle" data-pqremove="${idx}" aria-label="Remover da fila" ${localState.uploading ? 'disabled' : ''}>✕</button>
                  </div>
                `;
              }).join('')}
            </div>

            ${localState.uploading ? `
              <div class="mat-upload-progress">
                <span id="pdf-upload-label" class="field-hint">A carregar ${localState.progressDone} de ${localState.progressTotal}...</span>
                <div class="progress-track">
                  <div id="pdf-upload-bar" class="progress-fill perf-neutral" style="width:${Math.round((localState.progressDone / Math.max(1, localState.progressTotal)) * 100)}%;"></div>
                </div>
              </div>
            ` : ''}

            <div class="publish-actions">
              <button id="pdf-upload-submit" type="button" class="btn btn-primary" ${localState.uploading ? 'disabled' : ''}>
                ${localState.uploading ? 'A carregar...' : `Carregar ${localState.queue.length} ${localState.queue.length === 1 ? 'ficheiro' : 'ficheiros'}`}
              </button>
            </div>
          ` : ''}
        </div>
      `;

      const grpInp = container.querySelector('#pdf-batch-grupo');
      if (grpInp) {
        grpInp.addEventListener('input', function (e) { localState.batchGrupo = e.target.value; });
      }
      container.querySelectorAll('.pdf-queue-title').forEach(function (inp) {
        inp.addEventListener('input', function (e) {
          const idx = parseInt(inp.getAttribute('data-pqidx'), 10);
          if (!isNaN(idx) && localState.queue[idx]) localState.queue[idx].titulo = e.target.value;
        });
      });
      const clrBtn = container.querySelector('#pdf-queue-clear');
      if (clrBtn) clrBtn.addEventListener('click', clearQueue);
      container.querySelectorAll('[data-pqremove]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const idx = parseInt(btn.getAttribute('data-pqremove'), 10);
          if (!isNaN(idx)) {
            localState.queue.splice(idx, 1);
            render();
          }
        });
      });
      const subBtn = container.querySelector('#pdf-upload-submit');
      if (subBtn) subBtn.addEventListener('click', runUpload);
    }

    const api = { addFiles, clear: clearQueue };
    container._pdfQueueApi = api;
    if (ctx.initialFiles && ctx.initialFiles.length) {
      addFiles(ctx.initialFiles);
    }
    return api;
  }

  window.PortalMaterials = {
    BUCKET,
    fetchAllMaterials,
    fetchMaterialVotes,
    toggleMaterialVote,
    uploadSingleMaterial,
    updateMaterialMeta,
    deleteMaterial,
    downloadMaterialFile,
    renderMaterialsSection,
    mountPdfBatchQueue,
    formatBytes,
    formatDatePt,
    getExtBadgeInfo,
    cleanDisplayTitle,
  };
})();
