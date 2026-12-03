(function () {
  'use strict';

  const OWNER_UID_KEY = 'portal_owner_uid';
  const THEME_STORAGE_KEY = 'moodle_sim_dark_mode';
  const FAVORITES_KEY = 'portal_favorites';
  const LAST_OPENED_KEY = 'portal_last_opened';
  const PREFS_KEY = 'portal_prefs';
  const OFFLINE_QUEUE_KEY = 'portal_offline_sync_queue';
  let supportsPrefsColumn = true;

  const U = window.PortalUtils || {};
  const safeGet = U.safeGet || function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const safeSet = U.safeSet || function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };
  const safeRemove = U.safeRemove || function (k) { try { localStorage.removeItem(k); } catch (e) {} };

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
        if ((k.startsWith('moodle_') && k !== THEME_STORAGE_KEY) || k.startsWith('sim_') || k.startsWith('fp_')) {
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
    try {
      const rawP = safeGet(PREFS_KEY);
      if (rawP) {
        const objP = JSON.parse(rawP);
        if (objP && typeof objP === 'object') {
          delete objP.matFavorites;
          delete objP.matSeen;
          safeSet(PREFS_KEY, JSON.stringify(objP));
          if (window.PortalPrefs && typeof window.PortalPrefs.invalidateCache === 'function') {
            window.PortalPrefs.invalidateCache();
          }
        }
      }
    } catch (e) {}
  }

  function parseCompletedAt(raw) {
    if (raw && typeof raw.id === 'number' && raw.id > 1500000000000) {
      try { return new Date(raw.id).toISOString(); } catch (e) {}
    }
    const term = raw && typeof raw.terminada === 'string' ? raw.terminada.trim() : '';
    if (term) {
      // Formato PT-PT: "01/12/2026, 19:21:05" ou "01/12/2026 19:21"
      const m = term.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[,\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
      if (m) {
        const d = new Date(
          parseInt(m[3], 10),
          parseInt(m[2], 10) - 1,
          parseInt(m[1], 10),
          m[4] ? parseInt(m[4], 10) : 12,
          m[5] ? parseInt(m[5], 10) : 0,
          m[6] ? parseInt(m[6], 10) : 0
        );
        if (!isNaN(d.getTime())) return d.toISOString();
      }
      const parsed = Date.parse(term);
      if (!isNaN(parsed)) return new Date(parsed).toISOString();
    }
    return new Date().toISOString();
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

      let completedAt = parseCompletedAt(raw);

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

  async function pushSimulatorAttempts(userId, sim, allowDeletes, prevHadLocal) {
    if (!window.PortalDB || !userId || !sim || !sim.storageKey) return { synced: 0, deleted: 0 };
    const client = window.PortalDB.client;
    const rawList = readLocalAttempts(sim.storageKey);
    const rows = buildAttemptRows(userId, sim, rawList);

    if (rows.length > 0) {
      const { error } = await client
        .from('attempts')
        .upsert(rows, { onConflict: 'user_id,simulator_id,fingerprint', ignoreDuplicates: true });
      if (error) throw error;
    }

    let deleted = 0;
    // Só apagar na nuvem quando há tentativas locais ou confirmação de que existiam antes (evita apagar tudo se localStorage foi limpo)
    const canSafelyDelete = Boolean(allowDeletes) && (rows.length > 0 || prevHadLocal === true);
    if (canSafelyDelete) {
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
      .upsert(allRows, { onConflict: 'user_id,simulator_id,fingerprint', ignoreDuplicates: true });
    if (error) throw error;
    return allRows.length;
  }

  async function syncUserStateToCloud(userId, partial) {
    if (!window.PortalDB || !userId) return;
    const payload = Object.assign({ user_id: userId, updated_at: new Date().toISOString() }, partial);
    if (!supportsPrefsColumn && 'prefs' in payload) {
      delete payload.prefs;
    }
    let { error } = await window.PortalDB.client
      .from('user_state')
      .upsert(payload, { onConflict: 'user_id' });
    if (error && 'prefs' in payload && /prefs|column|schema cache/i.test(error.message || '')) {
      supportsPrefsColumn = false;
      delete payload.prefs;
      const retry = await window.PortalDB.client
        .from('user_state')
        .upsert(payload, { onConflict: 'user_id' });
      error = retry.error;
    }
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

    // Só limpar localStorage quando muda de utilizador (evita apagar progresso a meio de um teste do mesmo dono)
    if (prevOwner && prevOwner !== userId) {
      clearUserLocalData(simulators);
    }
    safeSet(OWNER_UID_KEY, userId);

    const fetchStatePromise = (async function () {
      const sel = supportsPrefsColumn
        ? 'favorites, last_opened, dark_mode, prefs'
        : 'favorites, last_opened, dark_mode';
      const r1 = await client.from('user_state').select(sel).eq('user_id', userId).maybeSingle();
      if (r1.error && supportsPrefsColumn && /prefs|column|schema cache/i.test(r1.error.message || '')) {
        supportsPrefsColumn = false;
        return client.from('user_state').select('favorites, last_opened, dark_mode').eq('user_id', userId).maybeSingle();
      }
      return r1;
    })();

    const [attemptsRes, stateRes] = await Promise.all([
      client
        .from('attempts')
        .select('storage_key, raw_attempt, completed_at')
        .eq('user_id', userId)
        .order('completed_at', { ascending: true }),
      fetchStatePromise,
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

    const sameOwner = !prevOwner || prevOwner === userId;

    function mergeAttemptsByFingerprint(cloudList, localList) {
      const merged = [];
      const seenFps = new Set();
      for (let i = 0; i < cloudList.length; i++) {
        const fp = makeFingerprint(cloudList[i], i);
        if (!seenFps.has(fp)) {
          seenFps.add(fp);
          merged.push(cloudList[i]);
        }
      }
      for (let i = 0; i < localList.length; i++) {
        const fp = makeFingerprint(localList[i], i);
        if (!seenFps.has(fp)) {
          seenFps.add(fp);
          merged.push(localList[i]);
        }
      }
      return merged;
    }

    // Atualizar chaves de tentativas preservando eventuais tentativas offline ainda não enviadas
    if (Array.isArray(simulators)) {
      for (let i = 0; i < simulators.length; i++) {
        const sk = simulators[i] && simulators[i].storageKey;
        if (!sk) continue;
        if (byKey.has(sk)) {
          const cloudList = byKey.get(sk);
          const finalList = sameOwner ? mergeAttemptsByFingerprint(cloudList, readLocalAttempts(sk)) : cloudList;
          safeSet(sk, JSON.stringify(finalList));
        } else if (!sameOwner) {
          safeRemove(sk);
        }
      }
    }
    byKey.forEach(function (cloudList, key) {
      const finalList = sameOwner ? mergeAttemptsByFingerprint(cloudList, readLocalAttempts(key)) : cloudList;
      safeSet(key, JSON.stringify(finalList));
    });

    if (!stateRes.error && stateRes.data) {
      const st = stateRes.data;
      if (Array.isArray(st.favorites)) {
        safeSet(FAVORITES_KEY, JSON.stringify(st.favorites));
      }
      if (st.last_opened && typeof st.last_opened === 'object') {
        safeSet(LAST_OPENED_KEY, JSON.stringify(st.last_opened));
      }
      if (st.prefs && typeof st.prefs === 'object' && !Array.isArray(st.prefs)) {
        try {
          const curRaw = safeGet(PREFS_KEY);
          const curObj = curRaw ? JSON.parse(curRaw) : {};
          const mergedPrefs = Object.assign({}, curObj, st.prefs);
          if (sameOwner) {
            ['matFavorites', 'matSeen'].forEach(function (field) {
              const aLocal = Array.isArray(curObj[field]) ? curObj[field].map(String) : [];
              const aCloud = Array.isArray(st.prefs[field]) ? st.prefs[field].map(String) : [];
              if (aLocal.length || aCloud.length) {
                mergedPrefs[field] = Array.from(new Set(aCloud.concat(aLocal)));
              }
            });
          }
          safeSet(PREFS_KEY, JSON.stringify(mergedPrefs));
        } catch (e) {
          safeSet(PREFS_KEY, JSON.stringify(st.prefs));
        }
        if (window.PortalPrefs && typeof window.PortalPrefs.invalidateCache === 'function') {
          window.PortalPrefs.invalidateCache();
        }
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

  function readOfflineQueue() {
    try {
      const raw = safeGet(OFFLINE_QUEUE_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }

  function writeOfflineQueue(arr) {
    if (!arr || arr.length === 0) safeRemove(OFFLINE_QUEUE_KEY);
    else safeSet(OFFLINE_QUEUE_KEY, JSON.stringify(arr));
  }

  function queueOfflineSync(userId, sim, allowDeletes, prevHadLocal) {
    if (!userId || !sim || !sim.id || !sim.storageKey) return 0;
    const all = readOfflineQueue();
    const prev = all.find(function (it) {
      return it.userId === userId && it.simId === sim.id;
    });
    const q = all.filter(function (it) {
      return !(it.userId === userId && it.simId === sim.id);
    });
    q.push({
      userId,
      simId: sim.id,
      courseId: sim.courseId || 'geral',
      teste: sim.teste || 'Geral',
      storageKey: sim.storageKey,
      numPerguntas: typeof sim.numPerguntas === 'number' ? sim.numPerguntas : 0,
      allowDeletes: Boolean(prev && prev.allowDeletes) || Boolean(allowDeletes),
      prevHadLocal: Boolean(prev && prev.prevHadLocal) || Boolean(prevHadLocal),
      queuedAt: Date.now(),
    });
    writeOfflineQueue(q);
    return q.length;
  }

  function clearOfflineQueueForUser(userId) {
    if (!userId) return;
    const keep = readOfflineQueue().filter(function (it) { return it.userId !== userId; });
    writeOfflineQueue(keep);
  }

  function getOfflineQueueCount(userId) {
    const q = readOfflineQueue();
    if (!userId) return q.length;
    return q.filter(function (it) { return it.userId === userId; }).length;
  }

  async function flushOfflineQueue(userId, simulators) {
    if (!window.PortalDB || !userId || navigator.onLine === false) {
      return { flushed: 0, remaining: getOfflineQueueCount(userId) };
    }
    const q = readOfflineQueue();
    if (q.length === 0) return { flushed: 0, remaining: 0 };

    const simMap = new Map();
    if (Array.isArray(simulators)) {
      for (let i = 0; i < simulators.length; i++) {
        if (simulators[i] && simulators[i].id) simMap.set(simulators[i].id, simulators[i]);
      }
    }

    const keep = [];
    let flushed = 0;
    for (let i = 0; i < q.length; i++) {
      const item = q[i];
      if (item.userId !== userId) {
        keep.push(item);
        continue;
      }
      const simObj = simMap.get(item.simId) || {
        id: item.simId,
        courseId: item.courseId,
        teste: item.teste,
        storageKey: item.storageKey,
        numPerguntas: item.numPerguntas,
      };
      try {
        await pushSimulatorAttempts(userId, simObj, item.allowDeletes, item.prevHadLocal);
        flushed += 1;
      } catch (e) {
        keep.push(item);
      }
    }

    writeOfflineQueue(keep);
    return { flushed, remaining: keep.filter(function (it) { return it.userId === userId; }).length };
  }

  window.PortalSync = {
    OWNER_UID_KEY,
    OFFLINE_QUEUE_KEY,
    normalizeAttempt,
    makeFingerprint,
    readLocalAttempts,
    clearUserLocalData,
    pushSimulatorAttempts,
    pushAllLocalAttempts,
    syncUserStateToCloud,
    hydrateSessionData,
    queueOfflineSync,
    getOfflineQueueCount,
    flushOfflineQueue,
    clearOfflineQueueForUser,
    resizeImageToDataUrl,
  };
})();
