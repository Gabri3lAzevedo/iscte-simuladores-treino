(function () {
  'use strict';

  const THEME_STORAGE_KEY = 'moodle_sim_dark_mode';
  const ACTIVE_VIEW_KEY = 'portal_active_view';
  const FAVORITES_KEY = 'portal_favorites';
  const LAST_OPENED_KEY = 'portal_last_opened';
  const VIEW_MODE_KEY = 'portal_view_mode';

  const STUDY_TYPE_ORDER = {
    'Banco Oficial': 1,
    'Treino': 2,
    'Prática': 3,
    'Exame': 4,
  };

  const state = {
    courses: [],
    simulators: [],
    activeView: 'all', // 'all' | 'favorites' | courseId
    viewMode: 'grid', // 'grid' | 'list'
    favorites: new Set(),
    continueDismissed: false,
    filters: {
      tipo: 'all',
      search: '',
      sort: 'default',
    },
  };

  const els = {
    sidebar: document.getElementById('sidebar'),
    sidebarOverlay: document.getElementById('sidebar-overlay'),
    sidebarOpen: document.getElementById('sidebar-open'),
    sidebarClose: document.getElementById('sidebar-close'),
    sidebarCourses: document.getElementById('sidebar-courses'),
    navCountFavorites: document.getElementById('nav-count-favorites'),
    navCountAll: document.getElementById('nav-count-all'),
    themeToggle: document.getElementById('theme-toggle'),
    exportBtn: document.getElementById('export-btn'),
    importBtn: document.getElementById('import-btn'),
    importFileInput: document.getElementById('import-file-input'),
    errorBanner: document.getElementById('error-banner'),
    viewTitle: document.getElementById('view-title'),
    viewSubtitle: document.getElementById('view-subtitle'),
    continueBanner: document.getElementById('continue-banner'),
    continueTitle: document.getElementById('continue-title'),
    continueMeta: document.getElementById('continue-meta'),
    continueLink: document.getElementById('continue-link'),
    continueDismiss: document.getElementById('continue-dismiss'),
    kpiCompleted: document.getElementById('kpi-completed'),
    kpiCompletedBar: document.getElementById('kpi-completed-bar'),
    kpiAttempts: document.getElementById('kpi-attempts'),
    kpiAverage: document.getElementById('kpi-average'),
    kpiFavorites: document.getElementById('kpi-favorites'),
    searchInput: document.getElementById('search-input'),
    filterTipo: document.getElementById('filter-tipo'),
    sortSelect: document.getElementById('sort-select'),
    viewToggleBtns: document.querySelectorAll('.view-toggle-btn'),
    simulatorsContainer: document.getElementById('simulators-container'),
    emptyState: document.getElementById('empty-state'),
    emptyTitle: document.getElementById('empty-title'),
    emptyMessage: document.getElementById('empty-message'),
    resetFiltersBtn: document.getElementById('reset-filters-btn'),
    toast: document.getElementById('toast'),
  };

  let toastTimer = null;

  function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeLocalStorageGet(key) {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function safeLocalStorageSet(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (e) {
      // Ignorar falhas de armazenamento
    }
  }

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      els.toast.classList.add('hidden');
    }, 3200);
  }

  function cleanTitle(rawTitle) {
    let text = String(rawTitle || '').trim();
    text = text.replace(/^Avalia[cç][aã]o\s*:\s*(?:Teste\s*\d+\s*[-–—:]\s*)?/i, '');
    text = text.replace(/^Simulador\s*[-–—:]\s*/i, '');
    return text.trim() || String(rawTitle || '');
  }

  function normalizeAttempt(raw, fallbackTotal) {
    if (!raw || typeof raw !== 'object') return null;

    const certas =
      typeof raw.certas === 'number'
        ? raw.certas
        : typeof raw.nota === 'number'
          ? raw.nota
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
      total,
      pct,
    };
  }

  function getSimulatorStats(sim) {
    if (!sim.storageKey) {
      return { attemptsCount: 0, bestPct: null, lastPct: null, avgPct: null };
    }

    const rawStr = safeLocalStorageGet(sim.storageKey);
    if (!rawStr) {
      return { attemptsCount: 0, bestPct: null, lastPct: null, avgPct: null };
    }

    let parsed = null;
    try {
      parsed = JSON.parse(rawStr);
    } catch (e) {
      return { attemptsCount: 0, bestPct: null, lastPct: null, avgPct: null };
    }

    let rawList = [];
    if (Array.isArray(parsed)) {
      rawList = parsed;
    } else if (parsed && typeof parsed === 'object') {
      rawList = [parsed];
    }

    const fallbackTotal = typeof sim.numPerguntas === 'number' ? sim.numPerguntas : 0;
    const validAttempts = [];

    for (let i = 0; i < rawList.length; i++) {
      const normalized = normalizeAttempt(rawList[i], fallbackTotal);
      if (normalized !== null) {
        validAttempts.push(normalized);
      }
    }

    if (validAttempts.length === 0) {
      return { attemptsCount: 0, bestPct: null, lastPct: null, avgPct: null };
    }

    let bestPct = validAttempts[0].pct;
    let sumPct = 0;
    for (let i = 0; i < validAttempts.length; i++) {
      const p = validAttempts[i].pct;
      if (p > bestPct) bestPct = p;
      sumPct += p;
    }

    return {
      attemptsCount: validAttempts.length,
      bestPct,
      lastPct: validAttempts[validAttempts.length - 1].pct,
      avgPct: Math.round(sumPct / validAttempts.length),
    };
  }

  function loadFavorites() {
    const raw = safeLocalStorageGet(FAVORITES_KEY);
    if (!raw) return new Set();
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
    } catch (e) {
      return new Set();
    }
  }

  function saveFavorites() {
    safeLocalStorageSet(FAVORITES_KEY, JSON.stringify(Array.from(state.favorites)));
  }

  function toggleFavorite(simId) {
    const id = String(simId);
    if (state.favorites.has(id)) {
      state.favorites.delete(id);
    } else {
      state.favorites.add(id);
    }
    saveFavorites();
    renderAll();
  }

  function recordLastOpened(sim) {
    const payload = {
      id: sim.id,
      courseId: sim.courseId,
      timestamp: Date.now(),
    };
    safeLocalStorageSet(LAST_OPENED_KEY, JSON.stringify(payload));
    state.continueDismissed = false;
  }

  function loadLastOpened() {
    const raw = safeLocalStorageGet(LAST_OPENED_KEY);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      return parsed && parsed.id ? parsed : null;
    } catch (e) {
      return null;
    }
  }

  function formatGrade20(pct) {
    return ((pct / 100) * 20).toFixed(1).replace('.', ',');
  }

  function getPerformanceClass(pct) {
    if (pct >= 80) return 'perf-good';
    if (pct >= 50) return 'perf-medium';
    return 'perf-low';
  }

  function getTipoBadgeClass(tipo) {
    const normalized = String(tipo || '').toLowerCase();
    if (normalized.includes('oficial')) return 'badge-tipo-oficial';
    if (normalized.includes('exame')) return 'badge-tipo-exame';
    if (normalized.includes('prática') || normalized.includes('pratica')) return 'badge-tipo-pratica';
    return 'badge-tipo-treino';
  }

  function updateThemeButton() {
    const isDark = document.documentElement.classList.contains('dark-mode');
    const icon = els.themeToggle.querySelector('.theme-icon');
    const label = els.themeToggle.querySelector('.theme-label');

    if (isDark) {
      icon.textContent = '☀️';
      label.textContent = 'Modo Claro';
    } else {
      icon.textContent = '🌙';
      label.textContent = 'Modo Escuro';
    }
  }

  function toggleTheme() {
    const isDark = document.documentElement.classList.toggle('dark-mode');
    safeLocalStorageSet(THEME_STORAGE_KEY, isDark ? 'true' : 'false');
    updateThemeButton();
  }

  function setViewMode(mode) {
    state.viewMode = mode === 'list' ? 'list' : 'grid';
    safeLocalStorageSet(VIEW_MODE_KEY, state.viewMode);

    for (let i = 0; i < els.viewToggleBtns.length; i++) {
      const btn = els.viewToggleBtns[i];
      const isActive = btn.getAttribute('data-mode') === state.viewMode;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    }
  }

  function openMobileSidebar() {
    els.sidebar.classList.add('open');
    els.sidebarOverlay.classList.remove('hidden');
  }

  function closeMobileSidebar() {
    els.sidebar.classList.remove('open');
    els.sidebarOverlay.classList.add('hidden');
  }

  function setActiveView(viewId) {
    state.activeView = viewId;
    safeLocalStorageSet(ACTIVE_VIEW_KEY, viewId);
    closeMobileSidebar();
    renderAll();
  }

  function showErrorBanner(messageHtml) {
    els.errorBanner.innerHTML = messageHtml;
    els.errorBanner.classList.remove('hidden');
  }

  function renderSidebar(enrichedSims) {
    els.navCountFavorites.textContent = String(
      enrichedSims.filter(function (s) {
        return state.favorites.has(String(s.id));
      }).length
    );
    els.navCountAll.textContent = String(enrichedSims.length);

    // Atualizar estado ativo nos atalhos fixos
    const staticBtns = document.querySelectorAll('.sidebar-nav > .nav-group .nav-item');
    for (let i = 0; i < staticBtns.length; i++) {
      const btn = staticBtns[i];
      btn.classList.toggle('active', btn.getAttribute('data-view') === state.activeView);
    }

    // Agrupar cadeiras por semestre
    const bySemestre = new Map();
    for (let i = 0; i < state.courses.length; i++) {
      const c = state.courses[i];
      const sem = c.semestre || 'Unidades Curriculares';
      if (!bySemestre.has(sem)) bySemestre.set(sem, []);
      bySemestre.get(sem).push(c);
    }

    let html = '';
    bySemestre.forEach(function (coursesInSem, semLabel) {
      html += `<div class="nav-group"><span class="nav-group-label">${escapeHtml(semLabel)}</span>`;
      for (let i = 0; i < coursesInSem.length; i++) {
        const c = coursesInSem[i];
        const courseSims = enrichedSims.filter(function (s) {
          return s.courseId === c.id;
        });
        const completed = courseSims.filter(function (s) {
          return s.stats.attemptsCount > 0;
        }).length;
        const isActive = state.activeView === c.id;
        const dotColor = escapeHtml(c.cor || '#2563eb');

        html += `
          <button type="button" class="nav-item ${isActive ? 'active' : ''}" data-view="${escapeHtml(c.id)}">
            <span class="nav-item-left">
              <span class="course-dot" style="background-color: ${dotColor};"></span>
              <span class="nav-item-text">${escapeHtml(c.sigla)} · ${escapeHtml(c.nome)}</span>
            </span>
            <span class="nav-count">${completed}/${courseSims.length}</span>
          </button>
        `;
      }
      html += '</div>';
    });

    els.sidebarCourses.innerHTML = html;
  }

  function renderViewHeader() {
    if (state.activeView === 'favorites') {
      els.viewTitle.textContent = 'Simuladores Fixados';
      els.viewSubtitle.textContent = 'Os teus simuladores marcados com estrela para acesso rápido.';
      return;
    }

    if (state.activeView === 'all') {
      els.viewTitle.textContent = 'Todas as Cadeiras';
      els.viewSubtitle.textContent = 'Visão global de todos os simuladores disponíveis.';
      return;
    }

    const course = state.courses.find(function (c) {
      return c.id === state.activeView;
    });

    if (course) {
      els.viewTitle.textContent = `${course.sigla} · ${course.nome}`;
      els.viewSubtitle.textContent = course.semestre || 'Unidade Curricular';
    } else {
      els.viewTitle.textContent = 'Simuladores';
      els.viewSubtitle.textContent = '';
    }
  }

  function renderContinueBanner(enrichedSims) {
    if (state.continueDismissed) {
      els.continueBanner.classList.add('hidden');
      return;
    }

    const last = loadLastOpened();
    if (!last) {
      els.continueBanner.classList.add('hidden');
      return;
    }

    const sim = enrichedSims.find(function (s) {
      return s.id === last.id;
    });

    if (!sim) {
      els.continueBanner.classList.add('hidden');
      return;
    }

    const st = sim.stats;
    const scoreText =
      st.attemptsCount > 0
        ? `Melhor nota: ${st.bestPct}% (${formatGrade20(st.bestPct)}/20)`
        : 'Por iniciar';

    els.continueTitle.textContent = cleanTitle(sim.titulo);
    els.continueMeta.textContent = `${sim.courseSigla}${sim.teste ? ' · ' + sim.teste : ''} · ${scoreText}`;
    els.continueLink.href = encodeURI(sim.caminho || '#');
    els.continueLink.onclick = function () {
      recordLastOpened(sim);
    };
    els.continueBanner.classList.remove('hidden');
  }

  function getContextSimulators(enrichedSims) {
    if (state.activeView === 'favorites') {
      return enrichedSims.filter(function (s) {
        return state.favorites.has(String(s.id));
      });
    }
    if (state.activeView === 'all') {
      return enrichedSims;
    }
    return enrichedSims.filter(function (s) {
      return s.courseId === state.activeView;
    });
  }

  function renderKpis(contextSims) {
    const total = contextSims.length;
    let completed = 0;
    let attempts = 0;
    let bestPctSum = 0;
    let favCount = 0;

    for (let i = 0; i < contextSims.length; i++) {
      const sim = contextSims[i];
      if (state.favorites.has(String(sim.id))) favCount++;
      if (sim.stats.attemptsCount > 0) {
        completed++;
        attempts += sim.stats.attemptsCount;
        bestPctSum += sim.stats.bestPct;
      }
    }

    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    els.kpiCompleted.textContent = `${completed} / ${total}`;
    els.kpiCompletedBar.style.width = `${pct}%`;
    els.kpiAttempts.textContent = String(attempts);
    els.kpiFavorites.textContent = `${favCount} ★`;

    if (completed > 0) {
      const avg = Math.round(bestPctSum / completed);
      els.kpiAverage.textContent = `${avg}% (${formatGrade20(avg)}/20)`;
    } else {
      els.kpiAverage.textContent = '—';
    }
  }

  function applyFilters(contextSims) {
    const query = state.filters.search.trim().toLowerCase();

    return contextSims.filter(function (sim) {
      if (state.filters.tipo !== 'all' && sim.tipo !== state.filters.tipo) {
        return false;
      }
      if (query) {
        const haystack = [sim.titulo, cleanTitle(sim.titulo), sim.unidades, sim.autor, sim.courseSigla, sim.teste]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }

  function sortSimsWithinGroup(sims) {
    const list = sims.slice();

    if (state.filters.sort === 'best-score') {
      list.sort(function (a, b) {
        const sa = a.stats.bestPct !== null ? a.stats.bestPct : -1;
        const sb = b.stats.bestPct !== null ? b.stats.bestPct : -1;
        return sb - sa;
      });
    } else if (state.filters.sort === 'least-practiced') {
      list.sort(function (a, b) {
        return a.stats.attemptsCount - b.stats.attemptsCount;
      });
    } else if (state.filters.sort === 'num-questions') {
      list.sort(function (a, b) {
        return (b.numPerguntas || 0) - (a.numPerguntas || 0);
      });
    } else {
      // Padrão (Estudo): Banco Oficial -> Treino -> Prática -> Exame
      list.sort(function (a, b) {
        const oa = STUDY_TYPE_ORDER[a.tipo] || 99;
        const ob = STUDY_TYPE_ORDER[b.tipo] || 99;
        if (oa !== ob) return oa - ob;
        return cleanTitle(a.titulo).localeCompare(cleanTitle(b.titulo), 'pt');
      });
    }

    return list;
  }

  function getTestSortWeight(testeName) {
    const lower = String(testeName || '').toLowerCase();
    if (lower.includes('exame') || lower.includes('recurso')) {
      return 10000;
    }
    const match = lower.match(/teste\s*(\d+)/);
    if (match) {
      return parseInt(match[1], 10);
    }
    return 0;
  }

  function groupSimulators(sims) {
    const useCoursePrefix = state.activeView === 'all' || state.activeView === 'favorites';
    const groupsMap = new Map();

    for (let i = 0; i < sims.length; i++) {
      const sim = sims[i];
      const testeLabel = sim.teste || 'Geral';
      const groupKey = useCoursePrefix ? `${sim.courseSigla} · ${testeLabel}` : testeLabel;

      if (!groupsMap.has(groupKey)) {
        groupsMap.set(groupKey, {
          key: groupKey,
          testeLabel,
          courseSigla: sim.courseSigla,
          sims: [],
        });
      }
      groupsMap.get(groupKey).sims.push(sim);
    }

    const groups = Array.from(groupsMap.values());
    groups.sort(function (a, b) {
      const wa = getTestSortWeight(a.testeLabel);
      const wb = getTestSortWeight(b.testeLabel);
      if (wa !== wb) return wb - wa;
      return a.key.localeCompare(b.key, 'pt');
    });

    return groups;
  }

  function buildCardHtml(sim) {
    const st = sim.stats;
    const isFav = state.favorites.has(String(sim.id));
    const isExam = String(sim.tipo || '').toLowerCase() === 'exame';
    const courseColor = escapeHtml(sim.courseColor || '#2563eb');
    const tipoClass = getTipoBadgeClass(sim.tipo);
    const safeHref = encodeURI(sim.caminho || '#');
    const displayTitle = cleanTitle(sim.titulo);
    const numPerguntasText =
      typeof sim.numPerguntas === 'number' && sim.numPerguntas > 0
        ? `${sim.numPerguntas} perguntas`
        : 'N.º de perguntas N/D';

    let statsHtml = '';
    if (st.attemptsCount > 0) {
      const perfClass = getPerformanceClass(st.bestPct);
      statsHtml = `
        <div class="sim-stats">
          <div class="sim-stats-row">
            <span>Melhor: <strong>${st.bestPct}% (${formatGrade20(st.bestPct)}/20)</strong></span>
            <span>${st.attemptsCount} ${st.attemptsCount === 1 ? 'tentativa' : 'tentativas'}</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill ${perfClass}" style="width: ${st.bestPct}%;"></div>
          </div>
        </div>
      `;
    } else {
      statsHtml = `
        <div class="sim-stats">
          <span class="sim-unstarted">Por iniciar</span>
        </div>
      `;
    }

    return `
      <article class="sim-card ${isExam ? 'is-exam' : ''}">
        <div class="sim-card-top">
          <div class="sim-badges">
            ${state.activeView === 'all' || state.activeView === 'favorites' ? `<span class="badge badge-uc" style="background-color: ${courseColor};">${escapeHtml(sim.courseSigla)}</span>` : ''}
            ${sim.tipo ? `<span class="badge ${tipoClass}">${escapeHtml(sim.tipo)}</span>` : ''}
          </div>
          <button
            type="button"
            class="star-btn ${isFav ? 'is-fav' : ''}"
            data-fav-id="${escapeHtml(sim.id)}"
            aria-label="${isFav ? 'Remover dos fixados' : 'Fixar simulador'}"
            title="${isFav ? 'Remover dos fixados' : 'Fixar simulador'}"
          >${isFav ? '★' : '☆'}</button>
        </div>

        <h3 class="sim-title">${escapeHtml(displayTitle)}</h3>

        <div class="sim-meta">
          <span>❓ ${escapeHtml(numPerguntasText)}</span>
          ${sim.unidades ? `<span>📘 ${escapeHtml(sim.unidades)}</span>` : ''}
          ${sim.autor ? `<span>✍️ ${escapeHtml(sim.autor)}</span>` : ''}
        </div>

        ${statsHtml}

        <a
          class="btn btn-primary btn-full sim-open-link"
          data-sim-id="${escapeHtml(sim.id)}"
          href="${escapeHtml(safeHref)}"
          target="_blank"
          rel="noopener"
        >Abrir Simulador</a>
      </article>
    `;
  }

  function buildListRowHtml(sim) {
    const st = sim.stats;
    const isFav = state.favorites.has(String(sim.id));
    const isExam = String(sim.tipo || '').toLowerCase() === 'exame';
    const courseColor = escapeHtml(sim.courseColor || '#2563eb');
    const tipoClass = getTipoBadgeClass(sim.tipo);
    const safeHref = encodeURI(sim.caminho || '#');
    const displayTitle = cleanTitle(sim.titulo);
    const numPerguntasText =
      typeof sim.numPerguntas === 'number' && sim.numPerguntas > 0
        ? `${sim.numPerguntas} perguntas`
        : 'N.º N/D';

    let progressHtml = '';
    if (st.attemptsCount > 0) {
      const perfClass = getPerformanceClass(st.bestPct);
      progressHtml = `
        <div class="sim-row-progress">
          <div class="sim-stats-row">
            <strong>${st.bestPct}% (${formatGrade20(st.bestPct)}/20)</strong>
            <span>${st.attemptsCount}x</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill ${perfClass}" style="width: ${st.bestPct}%;"></div>
          </div>
        </div>
      `;
    } else {
      progressHtml = `
        <div class="sim-row-progress">
          <span class="sim-unstarted">Por iniciar</span>
        </div>
      `;
    }

    return `
      <article class="sim-row ${isExam ? 'is-exam' : ''}">
        <button
          type="button"
          class="star-btn ${isFav ? 'is-fav' : ''}"
          data-fav-id="${escapeHtml(sim.id)}"
          aria-label="${isFav ? 'Remover dos fixados' : 'Fixar simulador'}"
          title="${isFav ? 'Remover dos fixados' : 'Fixar simulador'}"
        >${isFav ? '★' : '☆'}</button>

        <div class="sim-row-main">
          <div class="sim-row-header">
            ${state.activeView === 'all' || state.activeView === 'favorites' ? `<span class="badge badge-uc" style="background-color: ${courseColor};">${escapeHtml(sim.courseSigla)}</span>` : ''}
            ${sim.tipo ? `<span class="badge ${tipoClass}">${escapeHtml(sim.tipo)}</span>` : ''}
            <h3 class="sim-row-title">${escapeHtml(displayTitle)}</h3>
          </div>
          <div class="sim-meta">
            <span>❓ ${escapeHtml(numPerguntasText)}</span>
            ${sim.unidades ? `<span>📘 ${escapeHtml(sim.unidades)}</span>` : ''}
            ${sim.autor ? `<span>✍️ ${escapeHtml(sim.autor)}</span>` : ''}
          </div>
        </div>

        ${progressHtml}

        <div class="sim-row-actions">
          <a
            class="btn btn-primary btn-sm sim-open-link"
            data-sim-id="${escapeHtml(sim.id)}"
            href="${escapeHtml(safeHref)}"
            target="_blank"
            rel="noopener"
          >Abrir</a>
        </div>
      </article>
    `;
  }

  function hasActiveFilters() {
    return state.filters.tipo !== 'all' || state.filters.search.trim() !== '';
  }

  function renderSimulators(filteredSims, contextSimsCount) {
    if (filteredSims.length === 0) {
      els.simulatorsContainer.innerHTML = '';
      els.emptyState.classList.remove('hidden');

      if (state.activeView === 'favorites' && contextSimsCount === 0) {
        els.emptyTitle.textContent = 'Sem simuladores fixados';
        els.emptyMessage.textContent = 'Clica na estrela (☆) de qualquer simulador para o fixar aqui.';
        els.resetFiltersBtn.classList.add('hidden');
      } else if (contextSimsCount === 0) {
        els.emptyTitle.textContent = 'Ainda não existem simuladores disponíveis';
        els.emptyMessage.textContent =
          'Adiciona ficheiros HTML na pasta simuladores/ e executa scripts/scan_simulators.py para os listar aqui.';
        els.resetFiltersBtn.classList.add('hidden');
      } else {
        els.emptyTitle.textContent = 'Nenhum simulador encontrado';
        els.emptyMessage.textContent = 'Nenhum simulador corresponde aos filtros aplicados.';
        els.resetFiltersBtn.classList.toggle('hidden', !hasActiveFilters());
      }
      return;
    }

    els.emptyState.classList.add('hidden');
    const groups = groupSimulators(filteredSims);
    const expandAll = hasActiveFilters();
    let html = '';

    for (let g = 0; g < groups.length; g++) {
      const group = groups[g];
      const sortedSims = sortSimsWithinGroup(group.sims);
      const completedCount = sortedSims.filter(function (s) {
        return s.stats.attemptsCount > 0;
      }).length;
      const pct = sortedSims.length > 0 ? Math.round((completedCount / sortedSims.length) * 100) : 0;

      // Agregar unidades únicas no cabeçalho do grupo
      const unitsSet = new Set();
      for (let i = 0; i < sortedSims.length; i++) {
        if (sortedSims[i].unidades) unitsSet.add(sortedSims[i].unidades);
      }
      const unitsText = unitsSet.size > 0 ? Array.from(unitsSet).join(' · ') : '';
      const isOpen = expandAll || g === 0;

      let itemsHtml = '';
      if (state.viewMode === 'list') {
        itemsHtml = '<div class="simulators-list">';
        for (let i = 0; i < sortedSims.length; i++) {
          itemsHtml += buildListRowHtml(sortedSims[i]);
        }
        itemsHtml += '</div>';
      } else {
        itemsHtml = '<div class="simulators-grid">';
        for (let i = 0; i < sortedSims.length; i++) {
          itemsHtml += buildCardHtml(sortedSims[i]);
        }
        itemsHtml += '</div>';
      }

      html += `
        <details class="test-accordion" ${isOpen ? 'open' : ''}>
          <summary class="test-accordion-summary">
            <div class="test-summary-left">
              <span class="test-chevron" aria-hidden="true">▶</span>
              <h3 class="test-summary-title">${escapeHtml(group.key)}</h3>
              ${unitsText ? `<span class="test-summary-units">${escapeHtml(unitsText)}</span>` : ''}
            </div>
            <div class="test-summary-right">
              <span class="test-summary-count">${completedCount}/${sortedSims.length} concluídos</span>
              <div class="progress-track test-summary-progress">
                <div class="progress-fill ${getPerformanceClass(pct)}" style="width: ${pct}%;"></div>
              </div>
            </div>
          </summary>
          <div class="test-accordion-body">
            ${itemsHtml}
          </div>
        </details>
      `;
    }

    els.simulatorsContainer.innerHTML = html;
  }

  function renderAll() {
    const enrichedSims = state.simulators.map(function (sim) {
      return Object.assign({}, sim, {
        stats: getSimulatorStats(sim),
      });
    });

    renderSidebar(enrichedSims);
    renderViewHeader();
    renderContinueBanner(enrichedSims);

    const contextSims = getContextSimulators(enrichedSims);
    renderKpis(contextSims);

    const filteredSims = applyFilters(contextSims);
    renderSimulators(filteredSims, contextSims.length);
  }

  function exportProgress() {
    const catalogKeys = new Set();
    for (let i = 0; i < state.simulators.length; i++) {
      const sk = state.simulators[i].storageKey;
      if (sk) {
        catalogKeys.add(sk);
        catalogKeys.add(`${sk}_stats`);
      }
    }

    const exportedData = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key) continue;
        if (catalogKeys.has(key) || key.startsWith('moodle_') || key.startsWith('portal_')) {
          exportedData[key] = localStorage.getItem(key);
        }
      }
    } catch (e) {
      showToast('Erro ao aceder ao localStorage para exportar.');
      return;
    }

    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      data: exportedData,
    };

    const dateStr = new Date().toISOString().slice(0, 10);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `progresso-iscte-simuladores-${dateStr}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showToast('Progresso exportado com sucesso.');
  }

  function handleImportFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (e) {
      let parsed = null;
      try {
        parsed = JSON.parse(String(e.target.result || ''));
      } catch (err) {
        showToast('Ficheiro JSON inválido.');
        return;
      }

      if (!parsed || typeof parsed !== 'object' || !parsed.data || typeof parsed.data !== 'object' || Array.isArray(parsed.data)) {
        showToast('Formato inválido: o ficheiro deve conter um objeto "data".');
        return;
      }

      const confirmed = window.confirm('Isto vai importar e atualizar o teu progresso local. Continuar?');
      if (!confirmed) return;

      const entries = Object.entries(parsed.data);
      for (let i = 0; i < entries.length; i++) {
        const k = entries[i][0];
        const v = entries[i][1];
        if (typeof v === 'string') {
          safeLocalStorageSet(k, v);
        }
      }

      // Sincronizar tema e estado em memória
      const themeVal = safeLocalStorageGet(THEME_STORAGE_KEY);
      if (themeVal !== null) {
        document.documentElement.classList.toggle('dark-mode', themeVal === 'true');
        updateThemeButton();
      }

      state.favorites = loadFavorites();
      const savedMode = safeLocalStorageGet(VIEW_MODE_KEY);
      if (savedMode) setViewMode(savedMode);

      renderAll();
      showToast(`Progresso importado (${entries.length} chaves atualizadas).`);
    };
    reader.readAsText(file);
  }

  function bindEvents() {
    els.themeToggle.addEventListener('click', toggleTheme);
    els.sidebarOpen.addEventListener('click', openMobileSidebar);
    els.sidebarClose.addEventListener('click', closeMobileSidebar);
    els.sidebarOverlay.addEventListener('click', closeMobileSidebar);

    // Delegação na sidebar para atalhos e UCs
    els.sidebar.addEventListener('click', function (e) {
      const navBtn = e.target.closest('.nav-item[data-view]');
      if (!navBtn) return;
      const viewId = navBtn.getAttribute('data-view');
      if (viewId) setActiveView(viewId);
    });

    els.continueDismiss.addEventListener('click', function () {
      state.continueDismissed = true;
      els.continueBanner.classList.add('hidden');
    });

    els.searchInput.addEventListener('input', function (e) {
      state.filters.search = e.target.value;
      renderAll();
    });

    els.filterTipo.addEventListener('change', function (e) {
      state.filters.tipo = e.target.value;
      renderAll();
    });

    els.sortSelect.addEventListener('change', function (e) {
      state.filters.sort = e.target.value;
      renderAll();
    });

    for (let i = 0; i < els.viewToggleBtns.length; i++) {
      els.viewToggleBtns[i].addEventListener('click', function (e) {
        const mode = e.currentTarget.getAttribute('data-mode');
        setViewMode(mode);
        renderAll();
      });
    }

    // Delegação no container de simuladores (estrelas + registo de último aberto)
    els.simulatorsContainer.addEventListener('click', function (e) {
      const starBtn = e.target.closest('.star-btn[data-fav-id]');
      if (starBtn) {
        e.preventDefault();
        toggleFavorite(starBtn.getAttribute('data-fav-id'));
        return;
      }

      const openLink = e.target.closest('.sim-open-link[data-sim-id]');
      if (openLink) {
        const simId = openLink.getAttribute('data-sim-id');
        const sim = state.simulators.find(function (s) {
          return s.id === simId;
        });
        if (sim) {
          recordLastOpened(sim);
          // Atualizar banner em segundo plano sem impedir a abertura
          setTimeout(renderAll, 50);
        }
      }
    });

    els.resetFiltersBtn.addEventListener('click', function () {
      state.filters.tipo = 'all';
      state.filters.search = '';
      state.filters.sort = 'default';
      els.searchInput.value = '';
      els.filterTipo.value = 'all';
      els.sortSelect.value = 'default';
      renderAll();
    });

    els.exportBtn.addEventListener('click', exportProgress);

    els.importBtn.addEventListener('click', function () {
      els.importFileInput.value = '';
      els.importFileInput.click();
    });

    els.importFileInput.addEventListener('change', function (e) {
      const file = e.target.files && e.target.files[0];
      handleImportFile(file);
    });

    window.addEventListener('storage', function (e) {
      if (e.key === THEME_STORAGE_KEY) {
        document.documentElement.classList.toggle('dark-mode', e.newValue === 'true');
        updateThemeButton();
      }
      if (e.key === FAVORITES_KEY) {
        state.favorites = loadFavorites();
      }
      renderAll();
    });

    window.addEventListener('focus', function () {
      renderAll();
    });
  }

  function resolveInitialView(courses) {
    const savedView = safeLocalStorageGet(ACTIVE_VIEW_KEY);
    if (savedView === 'favorites' || savedView === 'all') {
      if (courses.length === 1 && savedView === 'all') {
        return courses[0].id;
      }
      return savedView;
    }

    if (savedView && courses.some(function (c) { return c.id === savedView; })) {
      return savedView;
    }

    return courses.length === 1 ? courses[0].id : 'all';
  }

  async function init() {
    updateThemeButton();
    state.favorites = loadFavorites();
    setViewMode(safeLocalStorageGet(VIEW_MODE_KEY) || 'grid');
    bindEvents();

    if (window.location.protocol === 'file:') {
      showErrorBanner(
        '<strong>Acesso via ficheiro local (<code>file://</code>) detetado</strong>' +
          'Os navegadores bloqueiam pedidos <code>fetch()</code> a ficheiros JSON locais por razões de segurança (CORS). ' +
          'Inicia um servidor local (ex.: <code>python -m http.server 8000</code>) e acede através de <code>http://localhost:8000</code>.'
      );
      return;
    }

    try {
      const coursesRes = await fetch('data/courses.json', { cache: 'no-store' });
      if (!coursesRes.ok) {
        throw new Error(`HTTP ${coursesRes.status} ao carregar data/courses.json`);
      }

      const courses = await coursesRes.json();
      if (!Array.isArray(courses)) {
        throw new Error('O ficheiro data/courses.json deve conter um array JSON.');
      }

      state.courses = courses;
      state.activeView = resolveInitialView(courses);

      const courseSimArrays = await Promise.all(
        courses.map(async function (course) {
          const res = await fetch(course.ficheiro, { cache: 'no-store' });
          if (!res.ok) {
            throw new Error(`HTTP ${res.status} ao carregar ${course.ficheiro}`);
          }
          const sims = await res.json();
          if (!Array.isArray(sims)) {
            throw new Error(`O ficheiro ${course.ficheiro} deve conter um array JSON.`);
          }
          return sims.map(function (sim) {
            return Object.assign({}, sim, {
              courseId: course.id,
              courseSigla: course.sigla,
              courseColor: course.cor,
            });
          });
        })
      );

      state.simulators = courseSimArrays.flat();
      renderAll();
    } catch (err) {
      showErrorBanner(
        '<strong>Não foi possível carregar os dados dos simuladores</strong>' +
          escapeHtml(err && err.message ? err.message : 'Erro desconhecido ao carregar os ficheiros JSON.')
      );
      renderAll();
    }
  }

  init();
})();
