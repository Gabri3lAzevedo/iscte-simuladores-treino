(function () {
  'use strict';

  const THEME_STORAGE_KEY = 'moodle_sim_dark_mode';

  const state = {
    courses: [],
    simulators: [],
    filters: {
      uc: 'all',
      teste: 'all',
      tipo: 'all',
      search: '',
      sort: 'default',
    },
  };

  const els = {
    themeToggle: document.getElementById('theme-toggle'),
    errorBanner: document.getElementById('error-banner'),
    kpiTotal: document.getElementById('kpi-total'),
    kpiCompleted: document.getElementById('kpi-completed'),
    kpiAttempts: document.getElementById('kpi-attempts'),
    kpiAverage: document.getElementById('kpi-average'),
    courseProgressList: document.getElementById('course-progress-list'),
    ucPills: document.getElementById('uc-pills'),
    searchInput: document.getElementById('search-input'),
    filterTeste: document.getElementById('filter-teste'),
    filterTipo: document.getElementById('filter-tipo'),
    sortSelect: document.getElementById('sort-select'),
    simulatorsGrid: document.getElementById('simulators-grid'),
    emptyState: document.getElementById('empty-state'),
    emptyTitle: document.getElementById('empty-title'),
    emptyMessage: document.getElementById('empty-message'),
    resetFiltersBtn: document.getElementById('reset-filters-btn'),
  };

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
      // Ignorar falhas de armazenamento (ex.: modo privado restrito)
    }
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
      return {
        attemptsCount: 0,
        bestPct: null,
        lastPct: null,
        avgPct: null,
      };
    }

    const rawStr = safeLocalStorageGet(sim.storageKey);
    if (!rawStr) {
      return {
        attemptsCount: 0,
        bestPct: null,
        lastPct: null,
        avgPct: null,
      };
    }

    let parsed = null;
    try {
      parsed = JSON.parse(rawStr);
    } catch (e) {
      return {
        attemptsCount: 0,
        bestPct: null,
        lastPct: null,
        avgPct: null,
      };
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
      return {
        attemptsCount: 0,
        bestPct: null,
        lastPct: null,
        avgPct: null,
      };
    }

    let bestPct = validAttempts[0].pct;
    let sumPct = 0;

    for (let i = 0; i < validAttempts.length; i++) {
      const p = validAttempts[i].pct;
      if (p > bestPct) bestPct = p;
      sumPct += p;
    }

    const lastPct = validAttempts[validAttempts.length - 1].pct;
    const avgPct = Math.round(sumPct / validAttempts.length);

    return {
      attemptsCount: validAttempts.length,
      bestPct,
      lastPct,
      avgPct,
    };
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

  function showErrorBanner(messageHtml) {
    els.errorBanner.innerHTML = messageHtml;
    els.errorBanner.classList.remove('hidden');
  }

  function populateDynamicFilters() {
    // Pills de UC (apenas visíveis quando há mais de 1 UC)
    if (state.courses.length > 1) {
      let pillsHtml = '<button type="button" class="uc-pill active" data-uc="all">Todas as UCs</button>';
      for (let i = 0; i < state.courses.length; i++) {
        const c = state.courses[i];
        pillsHtml += `<button type="button" class="uc-pill" data-uc="${escapeHtml(c.id)}">${escapeHtml(c.sigla)}</button>`;
      }
      els.ucPills.innerHTML = pillsHtml;
      els.ucPills.classList.remove('hidden');
    } else {
      els.ucPills.innerHTML = '';
      els.ucPills.classList.add('hidden');
    }

    // Opções de Teste
    const testesSet = new Set();
    for (let i = 0; i < state.simulators.length; i++) {
      if (state.simulators[i].teste) {
        testesSet.add(state.simulators[i].teste);
      }
    }

    const sortedTestes = Array.from(testesSet).sort();
    let testeOptions = '<option value="all">Teste: Todos</option>';
    for (let i = 0; i < sortedTestes.length; i++) {
      const t = sortedTestes[i];
      testeOptions += `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`;
    }
    els.filterTeste.innerHTML = testeOptions;
  }

  function renderSummary(enrichedSims) {
    const totalSims = enrichedSims.length;
    let completedCount = 0;
    let totalAttempts = 0;
    let bestPctSum = 0;

    for (let i = 0; i < enrichedSims.length; i++) {
      const st = enrichedSims[i].stats;
      if (st.attemptsCount > 0) {
        completedCount++;
        totalAttempts += st.attemptsCount;
        bestPctSum += st.bestPct;
      }
    }

    els.kpiTotal.textContent = String(totalSims);
    els.kpiCompleted.textContent = String(completedCount);
    els.kpiAttempts.textContent = String(totalAttempts);

    if (completedCount > 0) {
      const globalAvgPct = Math.round(bestPctSum / completedCount);
      els.kpiAverage.textContent = `${globalAvgPct}% (${formatGrade20(globalAvgPct)}/20)`;
    } else {
      els.kpiAverage.textContent = '—';
    }

    // Progresso por cadeira
    if (state.courses.length === 0) {
      els.courseProgressList.innerHTML = '';
      return;
    }

    let progressHtml = '';
    for (let i = 0; i < state.courses.length; i++) {
      const course = state.courses[i];
      const courseSims = enrichedSims.filter(function (s) {
        return s.courseId === course.id;
      });
      const courseCompleted = courseSims.filter(function (s) {
        return s.stats.attemptsCount > 0;
      }).length;
      const pct = courseSims.length > 0 ? Math.round((courseCompleted / courseSims.length) * 100) : 0;
      const dotColor = escapeHtml(course.cor || '#2563eb');

      progressHtml += `
        <article class="course-progress-card">
          <div class="course-progress-header">
            <span class="course-progress-title">
              <span class="course-dot" style="background-color: ${dotColor};"></span>
              <span>${escapeHtml(course.sigla)} — ${escapeHtml(course.nome)}</span>
            </span>
            <span class="course-progress-meta">${courseCompleted}/${courseSims.length} concluídos (${pct}%)</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill perf-neutral" style="width: ${pct}%; background-color: ${dotColor};"></div>
          </div>
        </article>
      `;
    }

    els.courseProgressList.innerHTML = progressHtml;
  }

  function applyFiltersAndSort(enrichedSims) {
    const query = state.filters.search.trim().toLowerCase();

    const filtered = enrichedSims.filter(function (sim) {
      if (state.filters.uc !== 'all' && sim.courseId !== state.filters.uc) {
        return false;
      }
      if (state.filters.teste !== 'all' && sim.teste !== state.filters.teste) {
        return false;
      }
      if (state.filters.tipo !== 'all' && sim.tipo !== state.filters.tipo) {
        return false;
      }
      if (query) {
        const haystack = [sim.titulo, sim.unidades, sim.autor, sim.courseSigla, sim.teste]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) {
          return false;
        }
      }
      return true;
    });

    if (state.filters.sort === 'best-score') {
      filtered.sort(function (a, b) {
        const scoreA = a.stats.bestPct !== null ? a.stats.bestPct : -1;
        const scoreB = b.stats.bestPct !== null ? b.stats.bestPct : -1;
        return scoreB - scoreA;
      });
    } else if (state.filters.sort === 'least-practiced') {
      filtered.sort(function (a, b) {
        return a.stats.attemptsCount - b.stats.attemptsCount;
      });
    }

    return filtered;
  }

  function hasActiveFilters() {
    return (
      state.filters.uc !== 'all' ||
      state.filters.teste !== 'all' ||
      state.filters.tipo !== 'all' ||
      state.filters.search.trim() !== ''
    );
  }

  function renderCards(filteredSims, totalSimsCount) {
    if (filteredSims.length === 0) {
      els.simulatorsGrid.innerHTML = '';
      els.emptyState.classList.remove('hidden');

      if (totalSimsCount === 0) {
        els.emptyTitle.textContent = 'Ainda não existem simuladores disponíveis';
        els.emptyMessage.textContent =
          'Adiciona ficheiros HTML na pasta simuladores/ e executa o script scan_simulators.py para os listar aqui.';
        els.resetFiltersBtn.classList.add('hidden');
      } else {
        els.emptyTitle.textContent = 'Nenhum simulador encontrado';
        els.emptyMessage.textContent = 'Nenhum simulador corresponde aos filtros ou termos de pesquisa aplicados.';
        els.resetFiltersBtn.classList.toggle('hidden', !hasActiveFilters());
      }
      return;
    }

    els.emptyState.classList.add('hidden');

    let cardsHtml = '';
    for (let i = 0; i < filteredSims.length; i++) {
      const sim = filteredSims[i];
      const st = sim.stats;
      const courseColor = escapeHtml(sim.courseColor || '#2563eb');
      const tipoClass = getTipoBadgeClass(sim.tipo);
      const safeHref = encodeURI(sim.caminho || '#');
      const numPerguntasText =
        typeof sim.numPerguntas === 'number' && sim.numPerguntas > 0
          ? `${sim.numPerguntas} perguntas`
          : 'N.º de perguntas N/D';

      let statsBlockHtml = '';
      if (st.attemptsCount > 0) {
        const perfClass = getPerformanceClass(st.bestPct);
        statsBlockHtml = `
          <div class="sim-stats">
            <div class="sim-stats-row">
              <span>Tentativas: <strong>${st.attemptsCount}</strong></span>
              <span>Melhor: <strong>${st.bestPct}% (${formatGrade20(st.bestPct)}/20)</strong></span>
            </div>
            <div class="progress-track">
              <div class="progress-fill ${perfClass}" style="width: ${st.bestPct}%;"></div>
            </div>
            <div class="sim-stats-row">
              <span>Última nota: <strong>${st.lastPct}% (${formatGrade20(st.lastPct)}/20)</strong></span>
            </div>
          </div>
        `;
      } else {
        statsBlockHtml = `
          <div class="sim-stats">
            <span class="sim-unstarted">Por iniciar · Sem tentativas registadas</span>
          </div>
        `;
      }

      cardsHtml += `
        <article class="sim-card">
          <div class="sim-badges">
            <span class="badge badge-uc" style="background-color: ${courseColor};">${escapeHtml(sim.courseSigla)}</span>
            ${sim.teste ? `<span class="badge badge-teste">${escapeHtml(sim.teste)}</span>` : ''}
            ${sim.tipo ? `<span class="badge ${tipoClass}">${escapeHtml(sim.tipo)}</span>` : ''}
          </div>

          <h2 class="sim-title">${escapeHtml(sim.titulo)}</h2>

          <div class="sim-meta">
            ${sim.unidades ? `<span>📘 ${escapeHtml(sim.unidades)}</span>` : ''}
            <span>❓ ${escapeHtml(numPerguntasText)}</span>
            ${sim.autor ? `<span>✍️ ${escapeHtml(sim.autor)}</span>` : ''}
          </div>

          ${statsBlockHtml}

          <div class="sim-actions">
            <a class="btn btn-primary" href="${escapeHtml(safeHref)}" target="_blank" rel="noopener">
              Abrir Simulador
            </a>
          </div>
        </article>
      `;
    }

    els.simulatorsGrid.innerHTML = cardsHtml;
  }

  function renderAll() {
    const enrichedSims = state.simulators.map(function (sim) {
      return Object.assign({}, sim, {
        stats: getSimulatorStats(sim),
      });
    });

    renderSummary(enrichedSims);
    const filtered = applyFiltersAndSort(enrichedSims);
    renderCards(filtered, enrichedSims.length);
  }

  function bindEvents() {
    els.themeToggle.addEventListener('click', toggleTheme);

    els.searchInput.addEventListener('input', function (e) {
      state.filters.search = e.target.value;
      renderAll();
    });

    els.filterTeste.addEventListener('change', function (e) {
      state.filters.teste = e.target.value;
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

    els.ucPills.addEventListener('click', function (e) {
      const btn = e.target.closest('.uc-pill');
      if (!btn) return;
      state.filters.uc = btn.getAttribute('data-uc') || 'all';
      const pills = els.ucPills.querySelectorAll('.uc-pill');
      for (let i = 0; i < pills.length; i++) {
        pills[i].classList.toggle('active', pills[i] === btn);
      }
      renderAll();
    });

    els.resetFiltersBtn.addEventListener('click', function () {
      state.filters.uc = 'all';
      state.filters.teste = 'all';
      state.filters.tipo = 'all';
      state.filters.search = '';
      state.filters.sort = 'default';

      els.searchInput.value = '';
      els.filterTeste.value = 'all';
      els.filterTipo.value = 'all';
      els.sortSelect.value = 'default';

      const pills = els.ucPills.querySelectorAll('.uc-pill');
      for (let i = 0; i < pills.length; i++) {
        pills[i].classList.toggle('active', pills[i].getAttribute('data-uc') === 'all');
      }

      renderAll();
    });

    window.addEventListener('storage', function (e) {
      if (e.key === THEME_STORAGE_KEY) {
        const shouldBeDark = e.newValue === 'true';
        document.documentElement.classList.toggle('dark-mode', shouldBeDark);
        updateThemeButton();
      }
      renderAll();
    });

    window.addEventListener('focus', function () {
      renderAll();
    });
  }

  async function init() {
    updateThemeButton();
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
      populateDynamicFilters();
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
