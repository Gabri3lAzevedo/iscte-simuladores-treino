(function () {
  'use strict';

  const THEME_STORAGE_KEY = 'moodle_sim_dark_mode';
  const ACTIVE_VIEW_KEY = 'portal_active_view';
  const FAVORITES_KEY = 'portal_favorites';
  const LAST_OPENED_KEY = 'portal_last_opened';
  const VIEW_MODE_KEY = 'portal_view_mode';

  const AVATAR_COLORS = ['#2563eb', '#7c3aed', '#db2777', '#dc2626', '#d97706', '#16a34a', '#0891b2', '#475569'];
  const AVATAR_EMOJIS = ['🎓', '💻', '🚀', '🧠', '⚡', '🦊', '🐼', '👾', '🎯', '🔥', '📚', '🦉'];

  const STUDY_TYPE_ORDER = {
    'Banco Oficial': 1,
    'Treino': 2,
    'Prática': 3,
    'Exame': 4,
  };

  const state = {
    user: null,
    profile: null,
    publicProfiles: [],
    selectedLoginProfile: null,
    courses: [],
    simulators: [],
    activeView: 'all', // 'all' | 'favorites' | 'admin' | courseId
    viewMode: 'grid',
    favorites: new Set(),
    continueDismissed: false,
    filters: {
      tipo: 'all',
      search: '',
      sort: 'default',
    },
    admin: {
      loaded: false,
      loading: false,
      tab: 'students', // 'students' | 'simulators' | 'activity'
      search: '',
      profiles: [],
      attempts: [],
    },
    signupAvatar: {
      bg: '#2563eb',
      emoji: '🎓',
      img: null,
    },
    editAvatar: {
      bg: '#2563eb',
      emoji: '🎓',
      img: null,
    },
  };

  const els = {
    // Auth Gate
    authGate: document.getElementById('auth-gate'),
    gateProfilesView: document.getElementById('gate-profiles-view'),
    gateLoginView: document.getElementById('gate-login-view'),
    gateSignupView: document.getElementById('gate-signup-view'),
    profilesGrid: document.getElementById('profiles-grid'),
    gateGlobalError: document.getElementById('gate-global-error'),
    loginAvatar: document.getElementById('login-avatar'),
    loginDisplayName: document.getElementById('login-display-name'),
    loginForm: document.getElementById('login-form'),
    loginUsername: document.getElementById('login-username'),
    loginPassword: document.getElementById('login-password'),
    loginError: document.getElementById('login-error'),
    loginSubmitBtn: document.getElementById('login-submit-btn'),
    loginBackBtn: document.getElementById('login-back-btn'),
    signupForm: document.getElementById('signup-form'),
    signupAvatarPreview: document.getElementById('signup-avatar-preview'),
    signupColorPalette: document.getElementById('signup-color-palette'),
    signupEmojiPalette: document.getElementById('signup-emoji-palette'),
    signupPhotoBtn: document.getElementById('signup-photo-btn'),
    signupPhotoClear: document.getElementById('signup-photo-clear'),
    signupPhotoInput: document.getElementById('signup-photo-input'),
    signupName: document.getElementById('signup-name'),
    signupUsernameHint: document.getElementById('signup-username-hint'),
    signupPassword: document.getElementById('signup-password'),
    signupPasswordConfirm: document.getElementById('signup-password-confirm'),
    signupError: document.getElementById('signup-error'),
    signupSubmitBtn: document.getElementById('signup-submit-btn'),
    signupBackBtn: document.getElementById('signup-back-btn'),

    // App Shell
    appShell: document.getElementById('app-shell'),
    sidebar: document.getElementById('sidebar'),
    sidebarOverlay: document.getElementById('sidebar-overlay'),
    sidebarOpen: document.getElementById('sidebar-open'),
    sidebarClose: document.getElementById('sidebar-close'),
    sidebarCourses: document.getElementById('sidebar-courses'),
    sidebarUserAvatar: document.getElementById('sidebar-user-avatar'),
    sidebarUserName: document.getElementById('sidebar-user-name'),
    sidebarUserHandle: document.getElementById('sidebar-user-handle'),
    sidebarAdminBadge: document.getElementById('sidebar-admin-badge'),
    editProfileBtn: document.getElementById('edit-profile-btn'),
    logoutBtn: document.getElementById('logout-btn'),
    navCountFavorites: document.getElementById('nav-count-favorites'),
    navCountAll: document.getElementById('nav-count-all'),
    navAdminBtn: document.getElementById('nav-admin-btn'),
    themeToggle: document.getElementById('theme-toggle'),
    exportBtn: document.getElementById('export-btn'),
    importBtn: document.getElementById('import-btn'),
    importFileInput: document.getElementById('import-file-input'),
    errorBanner: document.getElementById('error-banner'),

    // Student Workspace
    studentWorkspace: document.getElementById('student-workspace'),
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

    // Admin Workspace
    adminWorkspace: document.getElementById('admin-workspace'),
    adminRefreshBtn: document.getElementById('admin-refresh-btn'),
    adminKpiUsers: document.getElementById('admin-kpi-users'),
    adminKpiAttempts: document.getElementById('admin-kpi-attempts'),
    adminKpiAverage: document.getElementById('admin-kpi-average'),
    adminKpiActive: document.getElementById('admin-kpi-active'),
    adminTabBtns: document.querySelectorAll('.admin-tab-btn'),
    adminSearchInput: document.getElementById('admin-search-input'),
    adminContent: document.getElementById('admin-content'),

    // Modals
    editProfileModal: document.getElementById('edit-profile-modal'),
    editProfileClose: document.getElementById('edit-profile-close'),
    editProfileCancel: document.getElementById('edit-profile-cancel'),
    editProfileForm: document.getElementById('edit-profile-form'),
    editAvatarPreview: document.getElementById('edit-avatar-preview'),
    editColorPalette: document.getElementById('edit-color-palette'),
    editEmojiPalette: document.getElementById('edit-emoji-palette'),
    editPhotoBtn: document.getElementById('edit-photo-btn'),
    editPhotoClear: document.getElementById('edit-photo-clear'),
    editPhotoInput: document.getElementById('edit-photo-input'),
    editDisplayName: document.getElementById('edit-display-name'),
    editProfileError: document.getElementById('edit-profile-error'),
    editProfileSave: document.getElementById('edit-profile-save'),

    studentDetailModal: document.getElementById('student-detail-modal'),
    studentDetailClose: document.getElementById('student-detail-close'),
    studentDetailAvatar: document.getElementById('student-detail-avatar'),
    studentDetailTitle: document.getElementById('student-detail-title'),
    studentDetailSub: document.getElementById('student-detail-sub'),
    studentDetailBody: document.getElementById('student-detail-body'),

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
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }

  function safeLocalStorageSet(key, value) {
    try { localStorage.setItem(key, value); } catch (e) {}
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

  function formatGrade20(pct) {
    return ((pct / 100) * 20).toFixed(1).replace('.', ',');
  }

  function formatDuration(sec) {
    if (typeof sec !== 'number' || !isFinite(sec)) return '—';
    if (sec < 60) return `${sec}s`;
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}m ${String(s).padStart(2, '0')}s`;
  }

  function formatDateTimePt(isoStr) {
    if (!isoStr) return '—';
    try {
      const d = new Date(isoStr);
      return d.toLocaleString('pt-PT', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch (e) {
      return '—';
    }
  }

  function getPerformanceClass(pct) {
    if (pct >= 80) return 'perf-good';
    if (pct >= 50) return 'perf-medium';
    return 'perf-low';
  }

  function getScorePillClass(pct) {
    if (pct === null || pct === undefined) return 'none';
    if (pct >= 80) return 'good';
    if (pct >= 50) return 'medium';
    return 'low';
  }

  function getTipoBadgeClass(tipo) {
    const normalized = String(tipo || '').toLowerCase();
    if (normalized.includes('oficial')) return 'badge-tipo-oficial';
    if (normalized.includes('exame')) return 'badge-tipo-exame';
    if (normalized.includes('prática') || normalized.includes('pratica')) return 'badge-tipo-pratica';
    return 'badge-tipo-treino';
  }

  function renderAvatarInto(container, profileLike) {
    container.innerHTML = '';
    container.style.backgroundColor = (profileLike && profileLike.avatar_bg) || '#2563eb';
    if (profileLike && profileLike.avatar_img) {
      const img = document.createElement('img');
      img.src = profileLike.avatar_img;
      img.alt = profileLike.display_name || 'Avatar';
      container.appendChild(img);
    } else {
      container.textContent = (profileLike && profileLike.avatar_emoji) || '🎓';
    }
  }

  function buildAvatarHtml(profileLike, sizeClass) {
    const bg = escapeHtml((profileLike && profileLike.avatar_bg) || '#2563eb');
    const cls = sizeClass ? `profile-avatar-box ${sizeClass}` : 'profile-avatar-box';
    if (profileLike && profileLike.avatar_img) {
      return `<div class="${cls}" style="background-color:${bg};"><img src="${escapeHtml(profileLike.avatar_img)}" alt="${escapeHtml(profileLike.display_name || 'Avatar')}"></div>`;
    }
    return `<div class="${cls}" style="background-color:${bg};">${escapeHtml((profileLike && profileLike.avatar_emoji) || '🎓')}</div>`;
  }

  /* ==================== AVATAR BUILDER (SIGNUP + EDIT) ==================== */

  function setupAvatarBuilder(prefix, targetObj, previewEl, colorEl, emojiEl, photoBtn, photoClear, photoInput) {
    function refreshPreview() {
      renderAvatarInto(previewEl, {
        avatar_bg: targetObj.bg,
        avatar_emoji: targetObj.emoji,
        avatar_img: targetObj.img,
        display_name: 'Pré-visualização',
      });
      photoClear.classList.toggle('hidden', !targetObj.img);

      colorEl.querySelectorAll('.color-swatch').forEach(function (btn) {
        btn.classList.toggle('active', btn.getAttribute('data-color') === targetObj.bg);
      });
      emojiEl.querySelectorAll('.emoji-btn').forEach(function (btn) {
        btn.classList.toggle('active', !targetObj.img && btn.getAttribute('data-emoji') === targetObj.emoji);
      });
    }

    colorEl.innerHTML = AVATAR_COLORS.map(function (hex) {
      return `<button type="button" class="color-swatch" data-color="${hex}" style="background-color:${hex};" aria-label="Cor ${hex}"></button>`;
    }).join('');

    emojiEl.innerHTML = AVATAR_EMOJIS.map(function (em) {
      return `<button type="button" class="emoji-btn" data-emoji="${em}">${em}</button>`;
    }).join('');

    colorEl.addEventListener('click', function (e) {
      const btn = e.target.closest('.color-swatch');
      if (!btn) return;
      targetObj.bg = btn.getAttribute('data-color');
      targetObj.img = null;
      refreshPreview();
    });

    emojiEl.addEventListener('click', function (e) {
      const btn = e.target.closest('.emoji-btn');
      if (!btn) return;
      targetObj.emoji = btn.getAttribute('data-emoji');
      targetObj.img = null;
      refreshPreview();
    });

    photoBtn.addEventListener('click', function () {
      photoInput.value = '';
      photoInput.click();
    });

    photoClear.addEventListener('click', function () {
      targetObj.img = null;
      refreshPreview();
    });

    photoInput.addEventListener('change', async function (e) {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        targetObj.img = await window.PortalSync.resizeImageToDataUrl(file, 128);
        refreshPreview();
      } catch (err) {
        showToast(err.message || 'Erro ao carregar foto.');
      }
    });

    return refreshPreview;
  }

  let refreshSignupAvatar = function () {};
  let refreshEditAvatar = function () {};

  /* ==================== AUTH GATE (ESTILO NETFLIX) ==================== */

  function showGateView(which) {
    els.gateProfilesView.classList.toggle('hidden', which !== 'profiles');
    els.gateLoginView.classList.toggle('hidden', which !== 'login');
    els.gateSignupView.classList.toggle('hidden', which !== 'signup');
    els.loginError.classList.add('hidden');
    els.signupError.classList.add('hidden');
  }

  async function renderNetflixProfiles() {
    els.gateGlobalError.classList.add('hidden');
    els.profilesGrid.innerHTML = '<div class="profiles-loading">A carregar perfis...</div>';

    try {
      const profiles = await window.PortalDB.getPublicProfiles();
      state.publicProfiles = profiles;

      let html = '';
      for (let i = 0; i < profiles.length; i++) {
        const p = profiles[i];
        html += `
          <button type="button" class="profile-tile" data-select-username="${escapeHtml(p.username)}">
            ${buildAvatarHtml(p, '')}
            <span class="profile-tile-name">${escapeHtml(p.display_name)}</span>
          </button>
        `;
      }

      html += `
        <button type="button" class="profile-tile" data-action="create-profile">
          <div class="profile-avatar-box profile-avatar-add">+</div>
          <span class="profile-tile-name">Criar Perfil</span>
        </button>
      `;

      els.profilesGrid.innerHTML = html;
    } catch (err) {
      els.profilesGrid.innerHTML = `
        <button type="button" class="profile-tile" data-action="create-profile">
          <div class="profile-avatar-box profile-avatar-add">+</div>
          <span class="profile-tile-name">Criar Perfil</span>
        </button>
      `;
      els.gateGlobalError.textContent = 'Erro ao ligar ao Supabase: ' + (err.message || 'verifica a ligação.');
      els.gateGlobalError.classList.remove('hidden');
    }
  }

  function openLoginForProfile(profile) {
    state.selectedLoginProfile = profile;
    renderAvatarInto(els.loginAvatar, profile);
    els.loginDisplayName.textContent = profile.display_name;
    els.loginUsername.value = profile.username;
    els.loginPassword.value = '';
    showGateView('login');
    setTimeout(function () {
      els.loginPassword.focus();
    }, 30);
  }

  function openSignupForm() {
    state.signupAvatar.bg = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
    state.signupAvatar.emoji = AVATAR_EMOJIS[Math.floor(Math.random() * AVATAR_EMOJIS.length)];
    state.signupAvatar.img = null;
    els.signupForm.reset();
    els.signupUsernameHint.textContent = 'Identificador: —';
    refreshSignupAvatar();
    showGateView('signup');
    setTimeout(function () {
      els.signupName.focus();
    }, 30);
  }

  async function enterAuthenticatedApp(session) {
    state.user = session.user;
    state.profile = await window.PortalDB.getMyProfile(session.user.id);

    await window.PortalSync.hydrateSessionData(session.user.id, state.simulators);

    // Atualizar estado local hidratado
    const themeVal = safeLocalStorageGet(THEME_STORAGE_KEY);
    if (themeVal !== null) {
      document.documentElement.classList.toggle('dark-mode', themeVal === 'true');
      updateThemeButton();
    }
    state.favorites = loadFavorites();
    setViewMode(safeLocalStorageGet(VIEW_MODE_KEY) || 'grid', false);

    // Preencher cartão de utilizador na sidebar
    renderSidebarUser();

    // Resolver vista inicial
    state.activeView = resolveInitialView(state.courses);
    state.admin.loaded = false;

    els.authGate.classList.add('hidden');
    els.appShell.classList.remove('hidden');
    renderAll();
  }

  function renderSidebarUser() {
    if (!state.profile) return;
    renderAvatarInto(els.sidebarUserAvatar, state.profile);
    els.sidebarUserName.textContent = state.profile.display_name;
    els.sidebarUserHandle.textContent = `@${state.profile.username}`;
    const isAdmin = state.profile.role === 'admin';
    els.sidebarAdminBadge.classList.toggle('hidden', !isAdmin);
    els.navAdminBtn.classList.toggle('hidden', !isAdmin);
  }

  async function handleLogout() {
    try {
      await window.PortalDB.signOut();
    } catch (e) {}

    window.PortalSync.clearUserLocalData(state.simulators);
    state.user = null;
    state.profile = null;
    state.favorites = new Set();
    state.admin.loaded = false;
    state.admin.profiles = [];
    state.admin.attempts = [];

    els.appShell.classList.add('hidden');
    els.authGate.classList.remove('hidden');
    showGateView('profiles');
    await renderNetflixProfiles();
  }

  /* ==================== ESTATÍSTICAS LOCAIS / PORTAL ==================== */

  function getSimulatorStats(sim) {
    if (!sim.storageKey) {
      return { attemptsCount: 0, bestPct: null, lastPct: null, avgPct: null };
    }
    const rawList = window.PortalSync.readLocalAttempts(sim.storageKey);
    const fallbackTotal = typeof sim.numPerguntas === 'number' ? sim.numPerguntas : 0;
    const valid = [];

    for (let i = 0; i < rawList.length; i++) {
      const n = window.PortalSync.normalizeAttempt(rawList[i], fallbackTotal);
      if (n !== null) valid.push(n);
    }

    if (valid.length === 0) {
      return { attemptsCount: 0, bestPct: null, lastPct: null, avgPct: null };
    }

    let bestPct = valid[0].pct;
    let sumPct = 0;
    for (let i = 0; i < valid.length; i++) {
      if (valid[i].pct > bestPct) bestPct = valid[i].pct;
      sumPct += valid[i].pct;
    }

    return {
      attemptsCount: valid.length,
      bestPct,
      lastPct: valid[valid.length - 1].pct,
      avgPct: Math.round(sumPct / valid.length),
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
    const arr = Array.from(state.favorites);
    safeLocalStorageSet(FAVORITES_KEY, JSON.stringify(arr));
    if (state.user) {
      window.PortalSync.syncUserStateToCloud(state.user.id, { favorites: arr });
    }
  }

  function toggleFavorite(simId) {
    const id = String(simId);
    if (state.favorites.has(id)) state.favorites.delete(id);
    else state.favorites.add(id);
    saveFavorites();
    renderAll();
  }

  function recordLastOpened(sim) {
    const payload = { id: sim.id, courseId: sim.courseId, timestamp: Date.now() };
    safeLocalStorageSet(LAST_OPENED_KEY, JSON.stringify(payload));
    state.continueDismissed = false;
    if (state.user) {
      window.PortalSync.syncUserStateToCloud(state.user.id, { last_opened: payload });
    }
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

  function getSimulatorUrl(sim) {
    return `simulador.html?id=${encodeURIComponent(sim.id)}`;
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
    if (state.user) {
      window.PortalSync.syncUserStateToCloud(state.user.id, { dark_mode: isDark });
    }
  }

  function setViewMode(mode, shouldSync) {
    state.viewMode = mode === 'list' ? 'list' : 'grid';
    safeLocalStorageSet(VIEW_MODE_KEY, state.viewMode);
    for (let i = 0; i < els.viewToggleBtns.length; i++) {
      const btn = els.viewToggleBtns[i];
      const isActive = btn.getAttribute('data-mode') === state.viewMode;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    }
    if (shouldSync !== false && state.user) {
      window.PortalSync.syncUserStateToCloud(state.user.id, { view_mode: state.viewMode });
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
    if (viewId === 'admin' && (!state.profile || state.profile.role !== 'admin')) {
      return;
    }
    state.activeView = viewId;
    if (viewId !== 'admin') {
      safeLocalStorageSet(ACTIVE_VIEW_KEY, viewId);
    }
    closeMobileSidebar();
    renderAll();

    if (viewId === 'admin' && !state.admin.loaded) {
      loadAdminData();
    }
  }

  function showErrorBanner(messageHtml) {
    els.errorBanner.innerHTML = messageHtml;
    els.errorBanner.classList.remove('hidden');
  }

  /* ==================== RENDERIZAÇÃO DO PORTAL ==================== */

  function renderSidebar(enrichedSims) {
    els.navCountFavorites.textContent = String(
      enrichedSims.filter(function (s) { return state.favorites.has(String(s.id)); }).length
    );
    els.navCountAll.textContent = String(enrichedSims.length);

    const staticBtns = document.querySelectorAll('.sidebar-nav > .nav-group .nav-item');
    for (let i = 0; i < staticBtns.length; i++) {
      const btn = staticBtns[i];
      btn.classList.toggle('active', btn.getAttribute('data-view') === state.activeView);
    }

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
        const courseSims = enrichedSims.filter(function (s) { return s.courseId === c.id; });
        const completed = courseSims.filter(function (s) { return s.stats.attemptsCount > 0; }).length;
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
    const course = state.courses.find(function (c) { return c.id === state.activeView; });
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
    const sim = enrichedSims.find(function (s) { return s.id === last.id; });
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
    els.continueLink.href = getSimulatorUrl(sim);
    els.continueLink.onclick = function () {
      recordLastOpened(sim);
    };
    els.continueBanner.classList.remove('hidden');
  }

  function getContextSimulators(enrichedSims) {
    if (state.activeView === 'favorites') {
      return enrichedSims.filter(function (s) { return state.favorites.has(String(s.id)); });
    }
    if (state.activeView === 'all') return enrichedSims;
    return enrichedSims.filter(function (s) { return s.courseId === state.activeView; });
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
    els.kpiAverage.textContent = completed > 0
      ? `${Math.round(bestPctSum / completed)}% (${formatGrade20(Math.round(bestPctSum / completed))}/20)`
      : '—';
  }

  function applyFilters(contextSims) {
    const query = state.filters.search.trim().toLowerCase();
    return contextSims.filter(function (sim) {
      if (state.filters.tipo !== 'all' && sim.tipo !== state.filters.tipo) return false;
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
        return (b.stats.bestPct !== null ? b.stats.bestPct : -1) - (a.stats.bestPct !== null ? a.stats.bestPct : -1);
      });
    } else if (state.filters.sort === 'least-practiced') {
      list.sort(function (a, b) { return a.stats.attemptsCount - b.stats.attemptsCount; });
    } else if (state.filters.sort === 'num-questions') {
      list.sort(function (a, b) { return (b.numPerguntas || 0) - (a.numPerguntas || 0); });
    } else {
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
    if (lower.includes('exame') || lower.includes('recurso')) return 10000;
    const match = lower.match(/teste\s*(\d+)/);
    return match ? parseInt(match[1], 10) : 0;
  }

  function groupSimulators(sims) {
    const useCoursePrefix = state.activeView === 'all' || state.activeView === 'favorites';
    const groupsMap = new Map();

    for (let i = 0; i < sims.length; i++) {
      const sim = sims[i];
      const testeLabel = sim.teste || 'Geral';
      const groupKey = useCoursePrefix ? `${sim.courseSigla} · ${testeLabel}` : testeLabel;
      if (!groupsMap.has(groupKey)) {
        groupsMap.set(groupKey, { key: groupKey, testeLabel, courseSigla: sim.courseSigla, sims: [] });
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
    const safeHref = getSimulatorUrl(sim);
    const displayTitle = cleanTitle(sim.titulo);
    const numPerguntasText =
      typeof sim.numPerguntas === 'number' && sim.numPerguntas > 0
        ? `${sim.numPerguntas} perguntas`
        : 'N.º de perguntas N/D';

    let statsHtml = '';
    if (st.attemptsCount > 0) {
      statsHtml = `
        <div class="sim-stats">
          <div class="sim-stats-row">
            <span>Melhor: <strong>${st.bestPct}% (${formatGrade20(st.bestPct)}/20)</strong></span>
            <span>${st.attemptsCount} ${st.attemptsCount === 1 ? 'tentativa' : 'tentativas'}</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill ${getPerformanceClass(st.bestPct)}" style="width: ${st.bestPct}%;"></div>
          </div>
        </div>
      `;
    } else {
      statsHtml = `<div class="sim-stats"><span class="sim-unstarted">Por iniciar</span></div>`;
    }

    return `
      <article class="sim-card ${isExam ? 'is-exam' : ''}">
        <div class="sim-card-top">
          <div class="sim-badges">
            ${state.activeView === 'all' || state.activeView === 'favorites' ? `<span class="badge badge-uc" style="background-color: ${courseColor};">${escapeHtml(sim.courseSigla)}</span>` : ''}
            ${sim.tipo ? `<span class="badge ${tipoClass}">${escapeHtml(sim.tipo)}</span>` : ''}
          </div>
          <button type="button" class="star-btn ${isFav ? 'is-fav' : ''}" data-fav-id="${escapeHtml(sim.id)}" aria-label="${isFav ? 'Remover dos fixados' : 'Fixar simulador'}">${isFav ? '★' : '☆'}</button>
        </div>

        <h3 class="sim-title">${escapeHtml(displayTitle)}</h3>

        <div class="sim-meta">
          <span>❓ ${escapeHtml(numPerguntasText)}</span>
          ${sim.unidades ? `<span>📘 ${escapeHtml(sim.unidades)}</span>` : ''}
          ${sim.autor ? `<span>✍️ ${escapeHtml(sim.autor)}</span>` : ''}
        </div>

        ${statsHtml}

        <a class="btn btn-primary btn-full sim-open-link" data-sim-id="${escapeHtml(sim.id)}" href="${escapeHtml(safeHref)}">Abrir Simulador</a>
      </article>
    `;
  }

  function buildListRowHtml(sim) {
    const st = sim.stats;
    const isFav = state.favorites.has(String(sim.id));
    const isExam = String(sim.tipo || '').toLowerCase() === 'exame';
    const courseColor = escapeHtml(sim.courseColor || '#2563eb');
    const tipoClass = getTipoBadgeClass(sim.tipo);
    const safeHref = getSimulatorUrl(sim);
    const displayTitle = cleanTitle(sim.titulo);
    const numPerguntasText =
      typeof sim.numPerguntas === 'number' && sim.numPerguntas > 0
        ? `${sim.numPerguntas} perguntas`
        : 'N.º N/D';

    const progressHtml = st.attemptsCount > 0
      ? `
        <div class="sim-row-progress">
          <div class="sim-stats-row">
            <strong>${st.bestPct}% (${formatGrade20(st.bestPct)}/20)</strong>
            <span>${st.attemptsCount}x</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill ${getPerformanceClass(st.bestPct)}" style="width: ${st.bestPct}%;"></div>
          </div>
        </div>
      `
      : `<div class="sim-row-progress"><span class="sim-unstarted">Por iniciar</span></div>`;

    return `
      <article class="sim-row ${isExam ? 'is-exam' : ''}">
        <button type="button" class="star-btn ${isFav ? 'is-fav' : ''}" data-fav-id="${escapeHtml(sim.id)}" aria-label="${isFav ? 'Remover dos fixados' : 'Fixar simulador'}">${isFav ? '★' : '☆'}</button>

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
          <a class="btn btn-primary btn-sm sim-open-link" data-sim-id="${escapeHtml(sim.id)}" href="${escapeHtml(safeHref)}">Abrir</a>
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
        els.emptyMessage.textContent = 'Adiciona ficheiros HTML na pasta simuladores/ e corre o scanner.';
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
      const completedCount = sortedSims.filter(function (s) { return s.stats.attemptsCount > 0; }).length;
      const pct = sortedSims.length > 0 ? Math.round((completedCount / sortedSims.length) * 100) : 0;

      const unitsSet = new Set();
      for (let i = 0; i < sortedSims.length; i++) {
        if (sortedSims[i].unidades) unitsSet.add(sortedSims[i].unidades);
      }
      const unitsText = unitsSet.size > 0 ? Array.from(unitsSet).join(' · ') : '';
      const isOpen = expandAll || g === 0;

      let itemsHtml = state.viewMode === 'list' ? '<div class="simulators-list">' : '<div class="simulators-grid">';
      for (let i = 0; i < sortedSims.length; i++) {
        itemsHtml += state.viewMode === 'list' ? buildListRowHtml(sortedSims[i]) : buildCardHtml(sortedSims[i]);
      }
      itemsHtml += '</div>';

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
          <div class="test-accordion-body">${itemsHtml}</div>
        </details>
      `;
    }

    els.simulatorsContainer.innerHTML = html;
  }

  /* ==================== PAINEL DE MODERAÇÃO (ADMIN) ==================== */

  async function loadAdminData() {
    if (!state.profile || state.profile.role !== 'admin') return;
    state.admin.loading = true;
    els.adminContent.innerHTML = '<div class="empty-state"><p>A carregar dados da turma...</p></div>';

    try {
      const data = await window.PortalDB.fetchAdminOverview();
      state.admin.profiles = data.profiles;
      state.admin.attempts = data.attempts;
      state.admin.loaded = true;
    } catch (err) {
      els.adminContent.innerHTML = `<div class="alert-banner"><strong>Erro ao carregar moderação</strong>${escapeHtml(err.message || 'Sem permissão.')}</div>`;
      state.admin.loading = false;
      return;
    }

    state.admin.loading = false;
    renderAdminPanel();
  }

  function renderAdminPanel() {
    const profiles = state.admin.profiles;
    const attempts = state.admin.attempts;

    els.adminKpiUsers.textContent = String(profiles.length);
    els.adminKpiAttempts.textContent = String(attempts.length);

    if (attempts.length > 0) {
      const avg = Math.round(attempts.reduce(function (acc, a) { return acc + (a.pct || 0); }, 0) / attempts.length);
      els.adminKpiAverage.textContent = `${avg}% (${formatGrade20(avg)}/20)`;
    } else {
      els.adminKpiAverage.textContent = '—';
    }

    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const activeUsers = new Set();
    for (let i = 0; i < attempts.length; i++) {
      const t = new Date(attempts[i].completed_at).getTime();
      if (t >= sevenDaysAgo) activeUsers.add(attempts[i].user_id);
    }
    els.adminKpiActive.textContent = String(activeUsers.size);

    for (let i = 0; i < els.adminTabBtns.length; i++) {
      const btn = els.adminTabBtns[i];
      btn.classList.toggle('active', btn.getAttribute('data-admin-tab') === state.admin.tab);
    }

    const q = state.admin.search.trim().toLowerCase();
    const simById = new Map();
    for (let i = 0; i < state.simulators.length; i++) {
      simById.set(state.simulators[i].id, state.simulators[i]);
    }
    const profileById = new Map();
    for (let i = 0; i < profiles.length; i++) {
      profileById.set(profiles[i].id, profiles[i]);
    }

    els.adminSearchInput.classList.toggle('hidden', state.admin.tab === 'publish');

    if (state.admin.tab === 'publish') {
      if (!window.PortalPublisher) {
        els.adminContent.innerHTML = '<div class="alert-banner">Módulo publisher.js não carregado.</div>';
        return;
      }
      window.PortalPublisher.mountPublisher(els.adminContent, {
        courses: state.courses,
        simulators: state.simulators,
        defaultAuthor: (state.profile && state.profile.display_name) || 'Gabriel',
        showToast,
        onPublished: function (res) {
          if (res && res.newCourse && !state.courses.some(function (c) { return c.id === res.newCourse.id; })) {
            state.courses.push(res.newCourse);
          }
          if (res && res.simulator) {
            const course = state.courses.find(function (c) { return c.ficheiro === 'data/' + (res.newCourse ? res.newCourse.id : res.path.split('/')[1]) + '.json'; }) ||
              state.courses.find(function (c) { return c.id === res.path.split('/')[1]; });
            const enriched = Object.assign({}, res.simulator, {
              courseId: course ? course.id : res.path.split('/')[1],
              courseSigla: course ? course.sigla : res.path.split('/')[1].toUpperCase(),
              courseColor: course ? course.cor : '#2563eb',
            });
            const idx = state.simulators.findIndex(function (s) { return s.caminho === enriched.caminho; });
            if (idx >= 0) state.simulators[idx] = enriched;
            else state.simulators.push(enriched);
            renderSidebar(state.simulators.map(function (sim) { return Object.assign({}, sim, { stats: getSimulatorStats(sim) }); }));
          }
        },
      });
      return;
    }

    if (state.admin.tab === 'students') {
      const rows = profiles
        .filter(function (p) {
          if (!q) return true;
          return `${p.display_name} ${p.username}`.toLowerCase().includes(q);
        })
        .map(function (p) {
          const userAtts = attempts.filter(function (a) { return a.user_id === p.id; });
          const uniqueSims = new Set(userAtts.map(function (a) { return a.simulator_id; })).size;
          const avg = userAtts.length
            ? Math.round(userAtts.reduce(function (acc, a) { return acc + a.pct; }, 0) / userAtts.length)
            : null;
          const lastAt = userAtts.length ? userAtts[0].completed_at : null;
          return { p, count: userAtts.length, uniqueSims, avg, lastAt };
        })
        .sort(function (a, b) {
          if (b.count !== a.count) return b.count - a.count;
          return a.p.display_name.localeCompare(b.p.display_name, 'pt');
        });

      if (rows.length === 0) {
        els.adminContent.innerHTML = '<div class="empty-state"><p>Nenhum aluno encontrado.</p></div>';
        return;
      }

      els.adminContent.innerHTML = `
        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Aluno</th>
                <th>Simuladores</th>
                <th>Tentativas</th>
                <th>Média</th>
                <th>Última Atividade</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${rows.map(function (r) {
                const pill = r.avg !== null
                  ? `<span class="score-pill ${getScorePillClass(r.avg)}">${r.avg}% (${formatGrade20(r.avg)}/20)</span>`
                  : '<span class="score-pill none">Sem tentativas</span>';
                return `
                  <tr class="clickable-row" data-student-id="${escapeHtml(r.p.id)}">
                    <td>
                      <div class="admin-user-cell">
                        ${buildAvatarHtml(r.p, 'profile-avatar-sm')}
                        <div>
                          <strong>${escapeHtml(r.p.display_name)}</strong>
                          ${r.p.role === 'admin' ? '<span class="badge badge-mod">MOD</span>' : ''}
                          <div class="sidebar-user-handle">@${escapeHtml(r.p.username)}</div>
                        </div>
                      </div>
                    </td>
                    <td>${r.uniqueSims} / ${state.simulators.length}</td>
                    <td><strong>${r.count}</strong></td>
                    <td>${pill}</td>
                    <td>${escapeHtml(formatDateTimePt(r.lastAt))}</td>
                    <td><button type="button" class="btn btn-outline btn-xs">Ver detalhe</button></td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      `;
      return;
    }

    if (state.admin.tab === 'simulators') {
      const rows = state.simulators
        .filter(function (s) {
          if (!q) return true;
          return `${s.titulo} ${cleanTitle(s.titulo)} ${s.teste} ${s.courseSigla}`.toLowerCase().includes(q);
        })
        .map(function (s) {
          const simAtts = attempts.filter(function (a) { return a.simulator_id === s.id; });
          const uniqueStudents = new Set(simAtts.map(function (a) { return a.user_id; })).size;
          const avg = simAtts.length
            ? Math.round(simAtts.reduce(function (acc, a) { return acc + a.pct; }, 0) / simAtts.length)
            : null;
          return { s, count: simAtts.length, uniqueStudents, avg };
        })
        .sort(function (a, b) { return b.count - a.count; });

      els.adminContent.innerHTML = `
        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Simulador</th>
                <th>UC / Teste</th>
                <th>Alunos</th>
                <th>Tentativas</th>
                <th>Média da Turma</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              ${rows.map(function (r) {
                const pill = r.avg !== null
                  ? `<span class="score-pill ${getScorePillClass(r.avg)}">${r.avg}% (${formatGrade20(r.avg)}/20)</span>`
                  : '<span class="score-pill none">—</span>';
                return `
                  <tr>
                    <td><strong>${escapeHtml(cleanTitle(r.s.titulo))}</strong></td>
                    <td>${escapeHtml(r.s.courseSigla)} · ${escapeHtml(r.s.teste || 'Geral')}</td>
                    <td>${r.uniqueStudents} / ${profiles.length}</td>
                    <td>${r.count}</td>
                    <td>${pill}</td>
                    <td><button type="button" class="btn btn-danger-outline btn-xs" data-delete-sim="${escapeHtml(r.s.id)}" data-delete-course="${escapeHtml(r.s.courseId)}">Apagar</button></td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      `;
      return;
    }

    // Atividade Recente
    const recent = attempts
      .filter(function (a) {
        if (!q) return true;
        const p = profileById.get(a.user_id);
        const s = simById.get(a.simulator_id);
        const hay = `${p ? p.display_name : ''} ${s ? s.titulo : a.simulator_id} ${a.teste}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 40);

    if (recent.length === 0) {
      els.adminContent.innerHTML = '<div class="empty-state"><p>Ainda não existe atividade registada.</p></div>';
      return;
    }

    els.adminContent.innerHTML = `
      <div class="admin-table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th>Data</th>
              <th>Aluno</th>
              <th>Simulador</th>
              <th>Nota</th>
              <th>Tempo</th>
            </tr>
          </thead>
          <tbody>
            ${recent.map(function (a) {
              const p = profileById.get(a.user_id) || { display_name: 'Desconhecido', username: '?' };
              const s = simById.get(a.simulator_id);
              const simTitle = s ? cleanTitle(s.titulo) : a.simulator_id;
              const scoreTxt = a.certas !== null && a.total ? `${a.certas}/${a.total} (${a.pct}%)` : `${a.pct}%`;
              return `
                <tr class="clickable-row" data-student-id="${escapeHtml(a.user_id)}">
                  <td>${escapeHtml(formatDateTimePt(a.completed_at))}</td>
                  <td>
                    <div class="admin-user-cell">
                      ${buildAvatarHtml(p, 'profile-avatar-sm')}
                      <strong>${escapeHtml(p.display_name)}</strong>
                    </div>
                  </td>
                  <td>${escapeHtml(simTitle)} <span class="sidebar-user-handle">${escapeHtml(a.teste || '')}</span></td>
                  <td><span class="score-pill ${getScorePillClass(a.pct)}">${escapeHtml(scoreTxt)}</span></td>
                  <td>${escapeHtml(formatDuration(a.tempo_seg))}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function openStudentDetail(userId) {
    const p = state.admin.profiles.find(function (x) { return x.id === userId; });
    if (!p) return;
    const userAtts = state.admin.attempts.filter(function (a) { return a.user_id === userId; });

    const simById = new Map();
    for (let i = 0; i < state.simulators.length; i++) {
      simById.set(state.simulators[i].id, state.simulators[i]);
    }

    renderAvatarInto(els.studentDetailAvatar, p);
    els.studentDetailTitle.textContent = p.display_name;
    els.studentDetailSub.textContent = `@${p.username} · ${userAtts.length} ${userAtts.length === 1 ? 'tentativa registada' : 'tentativas registadas'}`;

    if (userAtts.length === 0) {
      els.studentDetailBody.innerHTML = '<div class="empty-state"><p>Este aluno ainda não completou nenhum simulador.</p></div>';
      els.studentDetailModal.classList.remove('hidden');
      return;
    }

    // Resumo por simulador
    const bySim = new Map();
    for (let i = 0; i < userAtts.length; i++) {
      const a = userAtts[i];
      if (!bySim.has(a.simulator_id)) {
        bySim.set(a.simulator_id, {
          simId: a.simulator_id,
          teste: a.teste,
          count: 0,
          bestPct: a.pct,
          lastPct: a.pct, // ordenado desc
          lastAt: a.completed_at,
        });
      }
      const entry = bySim.get(a.simulator_id);
      entry.count++;
      if (a.pct > entry.bestPct) entry.bestPct = a.pct;
    }

    const summaryRows = Array.from(bySim.values());

    els.studentDetailBody.innerHTML = `
      <div>
        <h4 class="detail-section-title">Resumo por Simulador (${summaryRows.length})</h4>
        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Simulador</th>
                <th>Tentativas</th>
                <th>Melhor</th>
                <th>Última</th>
              </tr>
            </thead>
            <tbody>
              ${summaryRows.map(function (r) {
                const s = simById.get(r.simId);
                const title = s ? cleanTitle(s.titulo) : r.simId;
                return `
                  <tr>
                    <td><strong>${escapeHtml(title)}</strong><div class="sidebar-user-handle">${escapeHtml(r.teste || '')}</div></td>
                    <td>${r.count}</td>
                    <td><span class="score-pill ${getScorePillClass(r.bestPct)}">${r.bestPct}% (${formatGrade20(r.bestPct)}/20)</span></td>
                    <td>${r.lastPct}%</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div>
        <h4 class="detail-section-title">Histórico de Tentativas (mais recentes)</h4>
        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Data</th>
                <th>Simulador</th>
                <th>Nota</th>
                <th>Tempo</th>
              </tr>
            </thead>
            <tbody>
              ${userAtts.slice(0, 25).map(function (a) {
                const s = simById.get(a.simulator_id);
                const title = s ? cleanTitle(s.titulo) : a.simulator_id;
                const scoreTxt = a.certas !== null && a.total ? `${a.certas}/${a.total} (${a.pct}%)` : `${a.pct}%`;
                return `
                  <tr>
                    <td>${escapeHtml(formatDateTimePt(a.completed_at))}</td>
                    <td>${escapeHtml(title)}</td>
                    <td><span class="score-pill ${getScorePillClass(a.pct)}">${escapeHtml(scoreTxt)}</span></td>
                    <td>${escapeHtml(formatDuration(a.tempo_seg))}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    els.studentDetailModal.classList.remove('hidden');
  }

  /* ==================== RENDER ALL ==================== */

  function renderAll() {
    const enrichedSims = state.simulators.map(function (sim) {
      return Object.assign({}, sim, { stats: getSimulatorStats(sim) });
    });

    renderSidebar(enrichedSims);

    const isAdminView = state.activeView === 'admin';
    els.studentWorkspace.classList.toggle('hidden', isAdminView);
    els.adminWorkspace.classList.toggle('hidden', !isAdminView);

    if (isAdminView) {
      if (state.admin.loaded) renderAdminPanel();
      return;
    }

    renderViewHeader();
    renderContinueBanner(enrichedSims);
    const contextSims = getContextSimulators(enrichedSims);
    renderKpis(contextSims);
    const filteredSims = applyFilters(contextSims);
    renderSimulators(filteredSims, contextSims.length);
  }

  /* ==================== EXPORTAR / IMPORTAR ==================== */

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
        if (!key || key === window.PortalSync.OWNER_UID_KEY) continue;
        if (catalogKeys.has(key) || key.startsWith('moodle_') || key.startsWith('portal_')) {
          exportedData[key] = localStorage.getItem(key);
        }
      }
    } catch (e) {
      showToast('Erro ao exportar progresso.');
      return;
    }

    const payload = {
      version: 2,
      profile: state.profile ? state.profile.username : null,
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
    reader.onload = async function (e) {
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

      if (!window.confirm('Isto vai importar e sincronizar este progresso com a tua conta na nuvem. Continuar?')) return;

      const entries = Object.entries(parsed.data);
      for (let i = 0; i < entries.length; i++) {
        const k = entries[i][0];
        const v = entries[i][1];
        if (typeof v === 'string' && k !== window.PortalSync.OWNER_UID_KEY) {
          safeLocalStorageSet(k, v);
        }
      }

      const themeVal = safeLocalStorageGet(THEME_STORAGE_KEY);
      if (themeVal !== null) {
        document.documentElement.classList.toggle('dark-mode', themeVal === 'true');
        updateThemeButton();
      }
      state.favorites = loadFavorites();
      const savedMode = safeLocalStorageGet(VIEW_MODE_KEY);
      if (savedMode) setViewMode(savedMode, false);

      if (state.user) {
        try {
          await window.PortalSync.pushAllLocalAttempts(state.user.id, state.simulators);
          await window.PortalSync.syncUserStateToCloud(state.user.id, {
            favorites: Array.from(state.favorites),
            dark_mode: document.documentElement.classList.contains('dark-mode'),
            view_mode: state.viewMode,
          });
          showToast('Progresso importado e sincronizado na nuvem ✓');
        } catch (err) {
          showToast('Importado localmente, mas falhou o envio para a nuvem.');
        }
      }

      renderAll();
    };
    reader.readAsText(file);
  }

  /* ==================== EVENTOS ==================== */

  function bindEvents() {
    refreshSignupAvatar = setupAvatarBuilder(
      'signup',
      state.signupAvatar,
      els.signupAvatarPreview,
      els.signupColorPalette,
      els.signupEmojiPalette,
      els.signupPhotoBtn,
      els.signupPhotoClear,
      els.signupPhotoInput
    );

    refreshEditAvatar = setupAvatarBuilder(
      'edit',
      state.editAvatar,
      els.editAvatarPreview,
      els.editColorPalette,
      els.editEmojiPalette,
      els.editPhotoBtn,
      els.editPhotoClear,
      els.editPhotoInput
    );

    // Gate: clique num perfil ou em Criar Perfil
    els.profilesGrid.addEventListener('click', function (e) {
      const createBtn = e.target.closest('[data-action="create-profile"]');
      if (createBtn) {
        openSignupForm();
        return;
      }
      const tile = e.target.closest('[data-select-username]');
      if (!tile) return;
      const username = tile.getAttribute('data-select-username');
      const found = state.publicProfiles.find(function (p) { return p.username === username; });
      if (found) openLoginForProfile(found);
    });

    els.loginBackBtn.addEventListener('click', function () {
      showGateView('profiles');
    });

    els.signupBackBtn.addEventListener('click', function () {
      showGateView('profiles');
    });

    els.signupName.addEventListener('input', function (e) {
      const norm = window.PortalDB.normalizeUsername(e.target.value);
      els.signupUsernameHint.textContent = norm ? `Identificador: @${norm}` : 'Identificador: —';
    });

    els.loginForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (!state.selectedLoginProfile) return;
      els.loginError.classList.add('hidden');
      els.loginSubmitBtn.disabled = true;
      els.loginSubmitBtn.textContent = 'A entrar...';

      try {
        const res = await window.PortalDB.signInProfile(
          state.selectedLoginProfile.username,
          els.loginPassword.value
        );
        await enterAuthenticatedApp(res.session);
      } catch (err) {
        els.loginError.textContent = /invalid login credentials/i.test(err.message || '')
          ? 'Palavra-passe incorreta.'
          : (err.message || 'Erro ao iniciar sessão.');
        els.loginError.classList.remove('hidden');
      } finally {
        els.loginSubmitBtn.disabled = false;
        els.loginSubmitBtn.textContent = 'Entrar';
      }
    });

    els.signupForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      els.signupError.classList.add('hidden');

      const pw = els.signupPassword.value;
      const pw2 = els.signupPasswordConfirm.value;
      if (pw !== pw2) {
        els.signupError.textContent = 'As palavras-passe não coincidem.';
        els.signupError.classList.remove('hidden');
        return;
      }

      els.signupSubmitBtn.disabled = true;
      els.signupSubmitBtn.textContent = 'A criar perfil...';

      try {
        const res = await window.PortalDB.signUpProfile({
          displayName: els.signupName.value,
          password: pw,
          avatarBg: state.signupAvatar.bg,
          avatarEmoji: state.signupAvatar.emoji,
          avatarImg: state.signupAvatar.img,
        });
        await enterAuthenticatedApp(res.session);
        showToast('Perfil criado com sucesso!');
      } catch (err) {
        els.signupError.textContent = err.message || 'Erro ao criar perfil.';
        els.signupError.classList.remove('hidden');
      } finally {
        els.signupSubmitBtn.disabled = false;
        els.signupSubmitBtn.textContent = 'Criar Perfil e Entrar';
      }
    });

    // Sidebar + App
    els.themeToggle.addEventListener('click', toggleTheme);
    els.sidebarOpen.addEventListener('click', openMobileSidebar);
    els.sidebarClose.addEventListener('click', closeMobileSidebar);
    els.sidebarOverlay.addEventListener('click', closeMobileSidebar);
    els.logoutBtn.addEventListener('click', handleLogout);

    els.sidebar.addEventListener('click', function (e) {
      const navBtn = e.target.closest('.nav-item[data-view]');
      if (!navBtn) return;
      const viewId = navBtn.getAttribute('data-view');
      if (viewId) setActiveView(viewId);
    });

    // Editar Perfil
    els.editProfileBtn.addEventListener('click', function () {
      if (!state.profile) return;
      state.editAvatar.bg = state.profile.avatar_bg || '#2563eb';
      state.editAvatar.emoji = state.profile.avatar_emoji || '🎓';
      state.editAvatar.img = state.profile.avatar_img || null;
      els.editDisplayName.value = state.profile.display_name || '';
      els.editProfileError.classList.add('hidden');
      refreshEditAvatar();
      els.editProfileModal.classList.remove('hidden');
    });

    function closeEditModal() {
      els.editProfileModal.classList.add('hidden');
    }

    els.editProfileClose.addEventListener('click', closeEditModal);
    els.editProfileCancel.addEventListener('click', closeEditModal);
    els.editProfileModal.addEventListener('click', function (e) {
      if (e.target === els.editProfileModal) closeEditModal();
    });

    els.editProfileForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (!state.user) return;
      els.editProfileError.classList.add('hidden');
      els.editProfileSave.disabled = true;

      try {
        const updated = await window.PortalDB.updateMyProfile(state.user.id, {
          display_name: els.editDisplayName.value,
          avatar_bg: state.editAvatar.bg,
          avatar_emoji: state.editAvatar.emoji,
          avatar_img: state.editAvatar.img,
        });
        state.profile = updated;
        renderSidebarUser();
        closeEditModal();
        showToast('Perfil atualizado ✓');
      } catch (err) {
        els.editProfileError.textContent = err.message || 'Erro ao atualizar perfil.';
        els.editProfileError.classList.remove('hidden');
      } finally {
        els.editProfileSave.disabled = false;
      }
    });

    // Controlos de Simuladores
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
        setViewMode(e.currentTarget.getAttribute('data-mode'), true);
        renderAll();
      });
    }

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
        const sim = state.simulators.find(function (s) { return s.id === simId; });
        if (sim) recordLastOpened(sim);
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
      handleImportFile(e.target.files && e.target.files[0]);
    });

    // Painel de Moderação
    els.adminRefreshBtn.addEventListener('click', loadAdminData);

    for (let i = 0; i < els.adminTabBtns.length; i++) {
      els.adminTabBtns[i].addEventListener('click', function (e) {
        state.admin.tab = e.currentTarget.getAttribute('data-admin-tab');
        renderAdminPanel();
      });
    }

    els.adminSearchInput.addEventListener('input', function (e) {
      state.admin.search = e.target.value;
      renderAdminPanel();
    });

    els.adminContent.addEventListener('click', async function (e) {
      const delBtn = e.target.closest('[data-delete-sim]');
      if (delBtn) {
        e.stopPropagation();
        const simId = delBtn.getAttribute('data-delete-sim');
        const courseId = delBtn.getAttribute('data-delete-course');
        const sim = state.simulators.find(function (s) { return s.id === simId; });
        const label = sim ? cleanTitle(sim.titulo) : simId;
        if (!window.confirm(`Tens a certeza de que queres apagar "${label}" do GitHub e do portal?`)) return;
        delBtn.disabled = true;
        delBtn.textContent = 'A apagar...';
        try {
          await window.PortalDB.deleteSimulator(courseId, simId);
          state.simulators = state.simulators.filter(function (s) { return s.id !== simId; });
          showToast('Simulador removido do GitHub ✓ (Pages atualiza em ~45s)');
          renderAll();
        } catch (err) {
          showToast(err.message || 'Erro ao apagar simulador.');
          delBtn.disabled = false;
          delBtn.textContent = 'Apagar';
        }
        return;
      }
      const row = e.target.closest('[data-student-id]');
      if (!row) return;
      openStudentDetail(row.getAttribute('data-student-id'));
    });

    els.studentDetailClose.addEventListener('click', function () {
      els.studentDetailModal.classList.add('hidden');
    });
    els.studentDetailModal.addEventListener('click', function (e) {
      if (e.target === els.studentDetailModal) els.studentDetailModal.classList.add('hidden');
    });

    window.addEventListener('storage', function (e) {
      if (e.key === THEME_STORAGE_KEY) {
        document.documentElement.classList.toggle('dark-mode', e.newValue === 'true');
        updateThemeButton();
      }
      if (state.user) renderAll();
    });

    window.addEventListener('focus', function () {
      if (state.user) renderAll();
    });
  }

  function resolveInitialView(courses) {
    const savedView = safeLocalStorageGet(ACTIVE_VIEW_KEY);
    if (savedView === 'favorites' || savedView === 'all') {
      if (courses.length === 1 && savedView === 'all') return courses[0].id;
      return savedView;
    }
    if (savedView && courses.some(function (c) { return c.id === savedView; })) {
      return savedView;
    }
    return courses.length === 1 ? courses[0].id : 'all';
  }

  async function loadCatalog() {
    const coursesRes = await fetch('data/courses.json', { cache: 'no-store' });
    if (!coursesRes.ok) throw new Error(`HTTP ${coursesRes.status} ao carregar data/courses.json`);
    const courses = await coursesRes.json();
    if (!Array.isArray(courses)) throw new Error('data/courses.json deve ser um array JSON.');

    state.courses = courses;

    const courseSimArrays = await Promise.all(
      courses.map(async function (course) {
        const res = await fetch(course.ficheiro, { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status} ao carregar ${course.ficheiro}`);
        const sims = await res.json();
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
  }

  async function init() {
    updateThemeButton();
    bindEvents();

    if (window.location.protocol === 'file:') {
      els.authGate.classList.add('hidden');
      els.appShell.classList.remove('hidden');
      showErrorBanner(
        '<strong>Acesso via ficheiro local (<code>file://</code>) detetado</strong>' +
          'Inicia um servidor local (<code>python -m http.server 8000</code>) e abre <code>http://localhost:8000</code>.'
      );
      return;
    }

    try {
      await loadCatalog();
    } catch (err) {
      els.gateGlobalError.textContent = err.message || 'Erro ao carregar catálogo.';
      els.gateGlobalError.classList.remove('hidden');
    }

    if (!window.PortalDB) {
      els.gateGlobalError.textContent = 'Não foi possível carregar o SDK do Supabase.';
      els.gateGlobalError.classList.remove('hidden');
      return;
    }

    try {
      const session = await window.PortalDB.getSession();
      if (session && session.user) {
        await enterAuthenticatedApp(session);
        return;
      }
    } catch (err) {
      console.warn('Sessão anterior inválida:', err.message);
    }

    showGateView('profiles');
    await renderNetflixProfiles();
  }

  init();
})();
