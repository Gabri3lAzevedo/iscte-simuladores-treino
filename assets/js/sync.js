(function () {
  'use strict';

  const OWNER_UID_KEY = 'portal_owner_uid';
  const THEME_STORAGE_KEY = 'moodle_sim_dark_mode';
  const FAVORITES_KEY = 'portal_favorites';
  const LAST_OPENED_KEY = 'portal_last_opened';
  const VIEW_MODE_KEY = 'portal_view_mode';

  function safeGet(key) {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function safeSet(key, val) {
    try {
      localStorage.setItem(key, val);
    } catch (e) {}
  }

  function safeRemove(key) {
    try {
      localStorage.removeItem(key);
    } catch (e) {}
  }

  function parseTempoSeg(raw) {
    if (typeof raw.tempoSeg === 'number' && isFinite(raw.tempoSeg)) {
      return Math.max(0, Math.round(raw.tempoSeg));
    }
    const txt = String(raw.tempoGasto || '');
    if (!txt) return null;
    const minMatch = txt.match(/(\d+)\s*minuto/i);
    const secMatch = txt.match(/(\d+)\s*segundo/i);
    if (!minMatch && !secMatch) return null;
    const mins = minMatch ? parseInt(minMatch[1], 10) : 0;
    const secs = secMatch ? parseInt(secMatch[1], 10) : 0;
    return mins * 60 + secs;
  }

  function normalizeAttempt(raw, fallbackTotal) {
    if (!raw || typeof raw !== 'object') return null;

    const certas =
      typeof raw.certas === 'number'
        ? raw.certas
        : typeof raw.nota === 'number'
          ? raw.nota
          : typeof raw.score === 'number'
            ? raw.score
            : null;

    const total =
      typeof raw.total === 'number' && raw.total > 0
        ? raw.total
        : typeof fallbackTotal === 'number' && fallbackTotal > 0
          ? fallbackTotal
          : 0;

    const pct =
      typeof raw.percentagem === 'number'
        ? Math.max(0, Math.min(100, Math.round(raw.percentagem)))
        : certas !== null && total > 0
          ? Math.max(0, Math.min(100, Math.round((certas / total) * 100)))
          : null;

    if (pct === null) return null;

    return {
      certas,
      total: total || null,
      pct,
      tempoSeg: parseTempoSeg(raw),
    };
  }

  function makeFingerprint(raw, index) {
    if (raw && (typeof raw.id === 'number' || (typeof raw.id === 'string' && raw.id.trim()))) {
      return `id:${raw.id}`;
    }
    const parts = [
      raw && raw.numero !== undefined ? raw.numero : index,
      raw && raw.iniciada ? raw.iniciada : '',
      raw && raw.terminada ? raw.terminada : '',
      raw && raw.tempoGasto ? raw.tempoGasto : '',
      raw && raw.certas !== undefined ? raw.certas : raw && raw.nota !== undefined ? raw.nota : '',
      raw && raw.percentagem !== undefined ? raw.percentagem : '',
    ];
    return `fp:${parts.join('|')}`;
  }

  function readLocalAttempts(storageKey) {
    if (!storageKey) return [];
    const rawStr = safeGet(storageKey);
    if (!rawStr) return [];
    try {
      const parsed = JSON.parse(rawStr);
      if (Array.isArray(parsed)) return parsed;
      if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed.attempts)) return parsed.attempts;
        if (Array.isArray(parsed.historico)) return parsed.historico;
        if (Array.isArray(parsed.tentativas)) return parsed.tentativas;
        return [parsed];
      }
      return [];
    } catch (e) {
      return [];
    }
  }

  function clearUserLocalData(simulators) {
    const keys = new Set();
    if (Array.isArray(simulators)) {
      for (let i = 0; i < simulators.length; i++) {
        const sk = simulators[i] && simulators[i].storageKey;
        if (sk) {
          keys.add(sk);
          keys.add(`${sk}_stats`);
        }
      }
    }
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k) continue;
        if ((k.startsWith('moodle_') && k !== THEME_STORAGE_KEY) || k.startsWith('sim_')) {
          keys.add(k);
        }
      }
    } catch (e) {}

    keys.forEach(function (k) {
      safeRemove(k);
    });
    safeRemove(FAVORITES_KEY);
    safeRemove(LAST_OPENED_KEY);
    safeRemove(OWNER_UID_KEY);
  }

  function buildAttemptRows(userId, sim, rawList) {
    const fallbackTotal = typeof sim.numPerguntas === 'number' ? sim.numPerguntas : 0;
    const rows = [];
    const seen = new Set();

    for (let i = 0; i < rawList.length; i++) {
      const raw = rawList[i];
      const norm = normalizeAttempt(raw, fallbackTotal);
      if (!norm) continue;
      const fp = makeFingerprint(raw, i);
      if (seen.has(fp)) continue;
      seen.add(fp);

      let completedAt = new Date().toISOString();
      if (typeof raw.id === 'number' && raw.id > 1500000000000) {
        try {
          completedAt = new Date(raw.id).toISOString();
        } catch (e) {}
      }

      rows.push({
        user_id: userId,
        simulator_id: sim.id,
        course_id: sim.courseId || 'geral',
        teste: sim.teste || 'Geral',
        storage_key: sim.storageKey,
        fingerprint: fp,
        certas: norm.certas,
        total: norm.total,
        pct: norm.pct,
        tempo_seg: norm.tempoSeg,
        raw_attempt: raw,
        completed_at: completedAt,
      });
    }
    return rows;
  }

  async function pushSimulatorAttempts(userId, sim, allowDeletes) {
    if (!window.PortalDB || !userId || !sim || !sim.storageKey) return { synced: 0, deleted: 0 };
    const client = window.PortalDB.client;
    const rawList = readLocalAttempts(sim.storageKey);
    const rows = buildAttemptRows(userId, sim, rawList);

    if (rows.length > 0) {
      const { error } = await client
        .from('attempts')
        .upsert(rows, { onConflict: 'user_id,simulator_id,fingerprint' });
      if (error) throw error;
    }

    let deleted = 0;
    if (allowDeletes) {
      const currentFps = new Set(rows.map(function (r) { return r.fingerprint; }));
      const { data: existing, error: fetchErr } = await client
        .from('attempts')
        .select('id, fingerprint')
        .eq('user_id', userId)
        .eq('simulator_id', sim.id);

      if (!fetchErr && Array.isArray(existing)) {
        const toDeleteIds = existing
          .filter(function (row) { return !currentFps.has(row.fingerprint); })
          .map(function (row) { return row.id; });

        if (toDeleteIds.length > 0) {
          const { error: delErr } = await client
            .from('attempts')
            .delete()
            .in('id', toDeleteIds);
          if (delErr) throw delErr;
          deleted = toDeleteIds.length;
        }
      }
    }

    return { synced: rows.length, deleted };
  }

  async function pushAllLocalAttempts(userId, simulators) {
    if (!window.PortalDB || !userId || !Array.isArray(simulators)) return 0;
    const allRows = [];
    for (let i = 0; i < simulators.length; i++) {
      const sim = simulators[i];
      if (!sim.storageKey) continue;
      const rawList = readLocalAttempts(sim.storageKey);
      if (rawList.length > 0) {
        allRows.push.apply(allRows, buildAttemptRows(userId, sim, rawList));
      }
    }
    if (allRows.length === 0) return 0;

    const { error } = await window.PortalDB.client
      .from('attempts')
      .upsert(allRows, { onConflict: 'user_id,simulator_id,fingerprint' });
    if (error) throw error;
    return allRows.length;
  }

  async function syncUserStateToCloud(userId, partial) {
    if (!window.PortalDB || !userId) return;
    const payload = Object.assign({ user_id: userId, updated_at: new Date().toISOString() }, partial);
    const { error } = await window.PortalDB.client
      .from('user_state')
      .upsert(payload, { onConflict: 'user_id' });
    if (error) {
      console.warn('Falha ao sincronizar user_state:', error.message);
    }
  }

  async function hydrateSessionData(userId, simulators) {
    if (!window.PortalDB || !userId) return;
    const client = window.PortalDB.client;
    const prevOwner = safeGet(OWNER_UID_KEY);

    // Se havia dados locais sem dono (upgrade da versão local) ou do mesmo utilizador, enviar para a nuvem primeiro
    if (!prevOwner || prevOwner === userId) {
      try {
        await pushAllLocalAttempts(userId, simulators);
      } catch (e) {
        console.warn('Aviso ao migrar tentativas locais:', e.message);
      }
    }

    // Limpar chaves de simuladores locais antes de hidratar com a verdade da nuvem
    clearUserLocalData(simulators);
    safeSet(OWNER_UID_KEY, userId);

    const [attemptsRes, stateRes] = await Promise.all([
      client
        .from('attempts')
        .select('storage_key, raw_attempt, completed_at')
        .eq('user_id', userId)
        .order('completed_at', { ascending: true }),
      client
        .from('user_state')
        .select('favorites, last_opened, dark_mode, view_mode')
        .eq('user_id', userId)
        .maybeSingle(),
    ]);

    if (attemptsRes.error) throw attemptsRes.error;

    const byKey = new Map();
    const rows = attemptsRes.data || [];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!r.storage_key || !r.raw_attempt) continue;
      if (!byKey.has(r.storage_key)) byKey.set(r.storage_key, []);
      byKey.get(r.storage_key).push(r.raw_attempt);
    }

    byKey.forEach(function (list, key) {
      safeSet(key, JSON.stringify(list));
    });

    if (!stateRes.error && stateRes.data) {
      const st = stateRes.data;
      if (Array.isArray(st.favorites)) {
        safeSet(FAVORITES_KEY, JSON.stringify(st.favorites));
      }
      if (st.last_opened && typeof st.last_opened === 'object') {
        safeSet(LAST_OPENED_KEY, JSON.stringify(st.last_opened));
      }
      if (typeof st.view_mode === 'string') {
        safeSet(VIEW_MODE_KEY, st.view_mode);
      }
      if (typeof st.dark_mode === 'boolean') {
        safeSet(THEME_STORAGE_KEY, st.dark_mode ? 'true' : 'false');
      }
    }
  }

  function resizeImageToDataUrl(file, maxSize) {
    const size = maxSize || 128;
    return new Promise(function (resolve, reject) {
      if (!file || !file.type.startsWith('image/')) {
        reject(new Error('Seleciona uma imagem válida (PNG, JPG ou WebP).'));
        return;
      }
      const reader = new FileReader();
      reader.onerror = function () {
        reject(new Error('Erro ao ler a imagem.'));
      };
      reader.onload = function (e) {
        const img = new Image();
        img.onerror = function () {
          reject(new Error('Não foi possível processar a imagem.'));
        };
        img.onload = function () {
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');

          // Recorte quadrado centrado (cover)
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

          let dataUrl = canvas.toDataURL('image/jpeg', 0.72);
          if (dataUrl.length > 40000) {
            dataUrl = canvas.toDataURL('image/jpeg', 0.5);
          }
          if (dataUrl.length > 44000) {
            reject(new Error('Imagem demasiado grande mesmo após compressão.'));
            return;
          }
          resolve(dataUrl);
        };
        img.src = String(e.target.result || '');
      };
      reader.readAsDataURL(file);
    });
  }

  window.PortalSync = {
    OWNER_UID_KEY,
    normalizeAttempt,
    makeFingerprint,
    readLocalAttempts,
    clearUserLocalData,
    pushSimulatorAttempts,
    pushAllLocalAttempts,
    syncUserStateToCloud,
    hydrateSessionData,
    resizeImageToDataUrl,
  };
})();
