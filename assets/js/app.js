(function () {
  'use strict';

  const THEME_STORAGE_KEY = 'moodle_sim_dark_mode';
  const FAVORITES_KEY = 'portal_favorites';
  const COURSE_NOTICES_CACHE_KEY = 'portal_course_notices_cache';
  const DEFAULT_COURSE_NOTICE = 'Precisa de ajuda';
  const LAST_OPENED_KEY = 'portal_last_opened';
  const SIDEBAR_COLLAPSED_KEY = 'portal_sidebar_collapsed';
  const SESSION_SCREEN_KEY = 'portal_session_screen';
  const SESSION_COURSE_KEY = 'portal_session_course';
  const SESSION_SECTION_KEY = 'portal_session_section';
  const SESSION_ADMIN_TAB_KEY = 'portal_session_admin_tab';
  const SESSION_ADMIN_RETURN_KEY = 'portal_session_admin_return';
  const VALID_ADMIN_TABS = new Set(['students', 'materials', 'simulators', 'activity', 'courses', 'ideas', 'publish']);

  const SEM2_PREVIEW_COURSES = [
    { id: 'aed', sigla: 'AED', nome: 'Algoritmia e Estrutura de Dados' },
    { id: 'cma', sigla: 'CMA', nome: 'Complementos de Matemática Aplicada' },
    { id: 'ea', sigla: 'EA', nome: 'Estatística Aplicada' },
    { id: 'ia', sigla: 'IA', nome: 'Inteligência Artificial' },
    { id: 'pgp', sigla: 'PGP', nome: 'Planeamento e Gestão de Projetos' },
  ];

  const AVATAR_COLORS = ['#2563eb', '#7c3aed', '#db2777', '#dc2626', '#d97706', '#16a34a', '#0891b2', '#475569'];
  const AVATAR_EMOJIS = ['🎓', '💻', '🚀', '🧠', '⚡', '🦊', '🐼', '👾', '🎯', '🔥', '📚', '🦉'];

  const STUDY_TYPE_ORDER = {
    'Banco Oficial': 1,
    'Treino': 2,
    'Prática': 3,
    'Exame': 4,
  };

  const SECTION_LABELS = {
    powerpoint: 'PowerPoint',
    resumos: 'Resumos',
    testes: 'Testes de Treino',
    exame: 'Exame Final de Treino',
  };

  const state = {
    screen: 'auth', // 'auth' | 'hub' | 'course' | 'admin'
    adminReturnScreen: 'hub',
    user: null,
    profile: null,
    publicProfiles: [],
    selectedLoginProfile: null,
    courses: [],
    courseNotices: {},
    timeline: [],
    simulators: [],
    materials: [],
    materialVotes: [],
    matFavorites: new Set(),
    matSeen: new Set(),
    featureIdeas: [],
    hubSemester: 1,
    onlineUsers: [],
    activeCourseId: null,
    activeSection: 'testes',
    inlinePublisherKey: '',
    accordionContextKey: '',
    openAccordions: null,
    editingSimulator: null,
    editingMaterial: null,
    manualSidebarOverride: false,
    favorites: new Set(),
    continueDismissed: false,
    filters: {
      tipo: 'all',
      search: '',
      sort: 'default',
      onlyFavorites: false,
      orderDir: 'desc',
    },
    admin: {
      loaded: false,
      loading: false,
      tab: 'students', // 'students' | 'materials' | 'simulators' | 'activity' | 'courses' | 'ideas' | 'publish'
      search: '',
      profiles: [],
      attempts: [],
      recentChats: [],
      editingCourseId: null,
      courseSaving: false,
      courseError: '',
      ideaSaving: false,
      ideaError: '',
      ideaPreselectUserId: null,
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
    offlineBanner: document.getElementById('offline-banner'),
    appSplash: document.getElementById('app-splash'),

    // Ecrã 1 · Auth Gate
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
    signupColorCustom: document.getElementById('signup-color-custom'),
    signupEmojiPalette: document.getElementById('signup-emoji-palette'),
    signupEmojiCustom: document.getElementById('signup-emoji-custom'),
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

    // Ecrã 2 · Hub de Cadeiras
    hubScreen: document.getElementById('hub-screen'),
    hubSearchBtn: document.getElementById('hub-search-btn'),
    hubThemeToggle: document.getElementById('hub-theme-toggle'),
    hubNotifBtn: document.getElementById('hub-notif-btn'),
    hubNotifBadge: document.getElementById('hub-notif-badge'),
    hubPodiumBtn: document.getElementById('hub-podium-btn'),
    hubPrefsBtn: document.getElementById('hub-prefs-btn'),
    hubInstallBtn: document.getElementById('hub-install-btn'),
    hubAdminBtn: document.getElementById('hub-admin-btn'),
    hubUserAvatar: document.getElementById('hub-user-avatar'),
    hubUserName: document.getElementById('hub-user-name'),
    hubEditProfileBtn: document.getElementById('hub-edit-profile-btn'),
    hubLogoutBtn: document.getElementById('hub-logout-btn'),
    hubSemSub: document.getElementById('hub-sem-sub'),
    hubSemPrev: document.getElementById('hub-sem-prev'),
    hubSemNext: document.getElementById('hub-sem-next'),
    coursesGrid: document.getElementById('courses-grid'),
    hubTimeline: document.getElementById('hub-timeline'),

    // Ecrã 3 · Página da Cadeira + Sidebar
    appShell: document.getElementById('app-shell'),
    sidebar: document.getElementById('sidebar'),
    sidebarOverlay: document.getElementById('sidebar-overlay'),
    sidebarToggle: document.getElementById('sidebar-toggle'),
    sidebarOpen: document.getElementById('sidebar-open'),
    sidebarClose: document.getElementById('sidebar-close'),
    sidebarUserAvatar: document.getElementById('sidebar-user-avatar'),
    sidebarUserName: document.getElementById('sidebar-user-name'),
    sidebarAdminBadge: document.getElementById('sidebar-admin-badge'),
    sidebarUserHandle: document.getElementById('sidebar-user-handle'),
    editProfileBtn: document.getElementById('edit-profile-btn'),
    logoutBtn: document.getElementById('logout-btn'),
    sidebarCourse: document.getElementById('sidebar-course'),
    sidebarCourseSigla: document.getElementById('sidebar-course-sigla'),
    sidebarCourseName: document.getElementById('sidebar-course-name'),
    changeCourseBtn: document.getElementById('change-course-btn'),
    sidebarSearchBtn: document.getElementById('sidebar-search-btn'),
    sectionNavBtns: document.querySelectorAll('.sidebar-nav .nav-item[data-section]'),
    navCountPowerpoint: document.getElementById('nav-count-powerpoint'),
    navCountResumos: document.getElementById('nav-count-resumos'),
    navCountTestes: document.getElementById('nav-count-testes'),
    navCountExame: document.getElementById('nav-count-exame'),
    mobileHubBtn: document.getElementById('mobile-hub-btn'),
    mobileCoursePill: document.getElementById('mobile-course-pill'),
    mobileBottomNav: document.getElementById('mobile-bottom-nav'),
    mobileNavSectionBtns: document.querySelectorAll('#mobile-bottom-nav .mnav-item[data-section]'),
    mnavCountPowerpoint: document.getElementById('mnav-count-powerpoint'),
    mnavCountResumos: document.getElementById('mnav-count-resumos'),
    mnavCountTestes: document.getElementById('mnav-count-testes'),
    mnavCountExame: document.getElementById('mnav-count-exame'),
    mnavCountChat: document.getElementById('mnav-count-chat'),
    themeToggle: document.getElementById('theme-toggle'),
    sidebarPrefsBtn: document.getElementById('sidebar-prefs-btn'),
    exportBtn: document.getElementById('export-btn'),
    importBtn: document.getElementById('import-btn'),
    importFileInput: document.getElementById('import-file-input'),
    sidebarInstallBtn: document.getElementById('sidebar-install-btn'),
    sidebarPodiumBtn: document.getElementById('sidebar-podium-btn'),
    mobileSearchBtn: document.getElementById('mobile-search-btn'),
    mobileNotifBtn: document.getElementById('mobile-notif-btn'),
    mobileNotifBadge: document.getElementById('mobile-notif-badge'),
    mobilePodiumBtn: document.getElementById('mobile-podium-btn'),
    mobilePrefsBtn: document.getElementById('mobile-prefs-btn'),
    navAdminBtn: document.getElementById('nav-admin-btn'),

    // Área Principal da Cadeira
    errorBanner: document.getElementById('error-banner'),
    viewTitle: document.getElementById('view-title'),
    viewSubtitle: document.getElementById('view-subtitle'),
    coursePresencePill: document.getElementById('course-presence-pill'),
    courseHelpCallout: document.getElementById('course-help-callout'),
    studentWorkspace: document.getElementById('student-workspace'),
    materialsWorkspace: document.getElementById('materials-workspace'),
    inlineSimPublisher: document.getElementById('inline-sim-publisher'),
    inlinePdfQueue: document.getElementById('inline-pdf-queue'),
    continueBanner: document.getElementById('continue-banner'),
    continueTitle: document.getElementById('continue-title'),
    continueMeta: document.getElementById('continue-meta'),
    continueLink: document.getElementById('continue-link'),
    continueDismiss: document.getElementById('continue-dismiss'),
    kpiAttempts: document.getElementById('kpi-attempts'),
    kpiAverage: document.getElementById('kpi-average'),
    kpiFavorites: document.getElementById('kpi-favorites'),
    searchInput: document.getElementById('search-input'),
    filterTipo: document.getElementById('filter-tipo'),
    sortSelect: document.getElementById('sort-select'),
    orderDirToggle: document.getElementById('order-dir-toggle'),
    orderDirLabel: document.getElementById('order-dir-label'),
    favoritesToggle: document.getElementById('favorites-toggle'),
    simulatorsContainer: document.getElementById('simulators-container'),
    emptyState: document.getElementById('empty-state'),
    emptyTitle: document.getElementById('empty-title'),
    emptyMessage: document.getElementById('empty-message'),
    resetFiltersBtn: document.getElementById('reset-filters-btn'),

    // Ecrã 4 · Moderação
    adminWorkspace: document.getElementById('admin-workspace'),
    adminBackBtn: document.getElementById('admin-back-btn'),
    adminRefreshBtn: document.getElementById('admin-refresh-btn'),
    adminKpiUsers: document.getElementById('admin-kpi-users'),
    adminKpiAttempts: document.getElementById('admin-kpi-attempts'),
    adminKpiAverage: document.getElementById('admin-kpi-average'),
    adminKpiActive: document.getElementById('admin-kpi-active'),
    adminTabBtns: document.querySelectorAll('.admin-tab-btn'),
    adminSearchInput: document.getElementById('admin-search-input'),
    adminContent: document.getElementById('admin-content'),

    // Modais e Toast
    editProfileModal: document.getElementById('edit-profile-modal'),
    editProfileClose: document.getElementById('edit-profile-close'),
    editProfileCancel: document.getElementById('edit-profile-cancel'),
    editProfileForm: document.getElementById('edit-profile-form'),
    editAvatarPreview: document.getElementById('edit-avatar-preview'),
    editColorPalette: document.getElementById('edit-color-palette'),
    editColorCustom: document.getElementById('edit-color-custom'),
    editEmojiPalette: document.getElementById('edit-emoji-palette'),
    editEmojiCustom: document.getElementById('edit-emoji-custom'),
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

    prefsModal: document.getElementById('prefs-modal'),
    prefsModalClose: document.getElementById('prefs-modal-close'),
    prefsModalBody: document.getElementById('prefs-modal-body'),

    podiumModal: document.getElementById('podium-modal'),
    podiumModalClose: document.getElementById('podium-modal-close'),
    podiumModalBody: document.getElementById('podium-modal-body'),

    editSimModal: document.getElementById('edit-sim-modal'),
    editSimClose: document.getElementById('edit-sim-close'),
    editSimCancel: document.getElementById('edit-sim-cancel'),
    editSimForm: document.getElementById('edit-sim-form'),
    editSimSub: document.getElementById('edit-sim-sub'),
    editSimTitulo: document.getElementById('edit-sim-titulo'),
    editSimTeste: document.getElementById('edit-sim-teste'),
    editSimTipo: document.getElementById('edit-sim-tipo'),
    editSimUnidades: document.getElementById('edit-sim-unidades'),
    editSimNum: document.getElementById('edit-sim-num'),
    editSimAutor: document.getElementById('edit-sim-autor'),
    editSimAutorHint: document.getElementById('edit-sim-autor-hint'),
    editSimError: document.getElementById('edit-sim-error'),
    editSimSave: document.getElementById('edit-sim-save'),

    editMatModal: document.getElementById('edit-mat-modal'),
    editMatClose: document.getElementById('edit-mat-close'),
    editMatCancel: document.getElementById('edit-mat-cancel'),
    editMatForm: document.getElementById('edit-mat-form'),
    editMatSub: document.getElementById('edit-mat-sub'),
    editMatTitulo: document.getElementById('edit-mat-titulo'),
    editMatGrupo: document.getElementById('edit-mat-grupo'),
    editMatGroupList: document.getElementById('edit-mat-group-list'),
    editMatCourse: document.getElementById('edit-mat-course'),
    editMatAutor: document.getElementById('edit-mat-autor'),
    editMatAutorHint: document.getElementById('edit-mat-autor-hint'),
    editMatError: document.getElementById('edit-mat-error'),
    editMatSave: document.getElementById('edit-mat-save'),

    cmdkModal: document.getElementById('cmdk-modal'),
    cmdkInput: document.getElementById('cmdk-input'),
    cmdkList: document.getElementById('cmdk-list'),
    cmdkClose: document.getElementById('cmdk-close'),
    toast: document.getElementById('toast'),
  };

  let toastTimer = null;

  /* ==================== UTILITÁRIOS ==================== */

  const U = window.PortalUtils || {};
  const escapeHtml = U.escapeHtml || function (v) { return String(v == null ? '' : v); };
  const safeGet = U.safeGet || function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const safeSet = U.safeSet || function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };

  function getPrefs() {
    if (window.PortalPrefs && typeof window.PortalPrefs.loadPrefs === 'function') {
      return window.PortalPrefs.loadPrefs();
    }
    return {
      defaultOrder: 'desc',
      accordionMode: 'first',
      defaultSection: 'auto',
      showContinueBanner: true,
      showKpis: true,
      showGrade20: true,
      openSimNewTab: false,
    };
  }

  function formatPctScore(pct) {
    if (pct === null || pct === undefined) return '—';
    return getPrefs().showGrade20 === false
      ? `${pct}%`
      : `${pct}% (${formatGrade20(pct)}/20)`;
  }

  function sessionGet(key) {
    try { return sessionStorage.getItem(key); } catch (e) { return null; }
  }

  function sessionSet(key, val) {
    try { sessionStorage.setItem(key, val); } catch (e) {}
  }

  function sessionRemove(key) {
    try { sessionStorage.removeItem(key); } catch (e) {}
  }

  let toastLeaveTimer = null;

  function isMotionReduced() {
    return (
      document.documentElement.getAttribute('data-motion') === 'reduced' ||
      Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    );
  }

  function triggerOnceAnim(el, cls, ms) {
    if (!el || isMotionReduced()) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    if (el._v31AnimTimer) clearTimeout(el._v31AnimTimer);
    el._v31AnimTimer = setTimeout(function () {
      el.classList.remove(cls);
      el._v31AnimTimer = null;
    }, ms || 240);
  }

  function showToast(message) {
    if (toastTimer) clearTimeout(toastTimer);
    if (toastLeaveTimer) clearTimeout(toastLeaveTimer);
    els.toast.classList.remove('is-leaving');
    els.toast.textContent = message;
    els.toast.classList.remove('hidden');
    if (!isMotionReduced()) {
      els.toast.style.animation = 'none';
      void els.toast.offsetWidth;
      els.toast.style.animation = '';
    }
    toastTimer = setTimeout(function () {
      if (isMotionReduced()) {
        els.toast.classList.add('hidden');
        return;
      }
      els.toast.classList.add('is-leaving');
      toastLeaveTimer = setTimeout(function () {
        els.toast.classList.add('hidden');
        els.toast.classList.remove('is-leaving');
      }, 230);
    }, 3100);
  }

  function cleanTitle(rawTitle) {
    let text = String(rawTitle || '').trim();
    text = text.replace(/^Avalia[cç][aã]o\s*:\s*(?:Teste\s*\d+\s*[-–—:]\s*)?/i, '');
    text = text.replace(/^Simulador\s*[-–—:]\s*/i, '');
    return text.trim() || String(rawTitle || '');
  }

  function extractFirstGrapheme(str) {
    const trimmed = String(str || '').trim();
    if (!trimmed) return '';
    if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
      const seg = new Intl.Segmenter('pt', { granularity: 'grapheme' });
      const first = seg.segment(trimmed)[Symbol.iterator]().next();
      return first && !first.done ? first.value.segment : '';
    }
    return Array.from(trimmed)[0] || '';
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

  function formatDateOnlyPt(isoStr) {
    if (!isoStr) return '—';
    try {
      return new Date(isoStr).toLocaleDateString('pt-PT', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
    } catch (e) {
      return '—';
    }
  }

  function formatScoreFraction(certas, total, pct) {
    if (certas !== null && certas !== undefined && total) {
      return `${certas}/${total} (${pct}%)`;
    }
    return pct !== null && pct !== undefined ? `${pct}%` : '—';
  }

  const formatDateTimePt = U.formatDateTimePt;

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

  function isExamSim(sim) {
    return String(sim && sim.tipo ? sim.tipo : '').toLowerCase() === 'exame';
  }

  function getSimulatorUrl(sim) {
    return `simulador.html?id=${encodeURIComponent(sim.id)}`;
  }

  const renderAvatarInto = U.renderAvatarInto;
  const buildAvatarHtml = U.buildAvatarHtml;

  function showErrorBanner(messageHtml) {
    els.errorBanner.innerHTML = messageHtml;
    els.errorBanner.classList.remove('hidden');
  }

  /* ==================== GESTÃO DE ECRÃS ==================== */

  function hideSplashSmoothly() {
    if (!els.appSplash || els.appSplash.classList.contains('hidden') || els.appSplash.classList.contains('is-leaving')) {
      return;
    }
    if (isMotionReduced()) {
      els.appSplash.classList.add('hidden');
      return;
    }
    els.appSplash.classList.add('is-leaving');
    setTimeout(function () {
      if (els.appSplash) {
        els.appSplash.classList.add('hidden');
        els.appSplash.classList.remove('is-leaving');
      }
    }, 280);
  }

  function setScreen(nextScreen) {
    const screenChanged = state.screen !== nextScreen || (els.appSplash && !els.appSplash.classList.contains('hidden'));
    state.screen = nextScreen;
    hideSplashSmoothly();
    document.body.classList.toggle('screen-auth', nextScreen === 'auth');
    document.body.classList.toggle('screen-hub', nextScreen === 'hub');
    document.body.classList.toggle('screen-course', nextScreen === 'course');
    document.body.classList.toggle('screen-admin', nextScreen === 'admin');
    els.authGate.classList.toggle('hidden', nextScreen !== 'auth');
    els.hubScreen.classList.toggle('hidden', nextScreen !== 'hub');
    els.appShell.classList.toggle('hidden', nextScreen !== 'course');
    els.adminWorkspace.classList.toggle('hidden', nextScreen !== 'admin');
    if (screenChanged) {
      const targetEl = nextScreen === 'auth'
        ? els.authGate
        : nextScreen === 'hub'
          ? els.hubScreen
          : nextScreen === 'course'
            ? els.appShell
            : els.adminWorkspace;
      triggerOnceAnim(targetEl, 'is-view-enter', 380);
    }
    if (window.PortalCommunity && typeof window.PortalCommunity.setActiveScreen === 'function') {
      window.PortalCommunity.setActiveScreen(nextScreen);
    }
    pushCurrentPresence();
    window.scrollTo({ top: 0 });
  }

  function pushCurrentPresence() {
    if (!window.PortalCommunity || typeof window.PortalCommunity.updatePresence !== 'function' || !state.user) return;
    const course = state.screen === 'course' && state.activeCourseId
      ? state.courses.find(function (c) { return c.id === state.activeCourseId; })
      : null;
    window.PortalCommunity.updatePresence({
      screen: state.screen,
      courseId: course ? course.id : null,
      courseSigla: course ? course.sigla : null,
      section: course ? state.activeSection : null,
    });
  }

  function renderCoursePresencePill() {
    if (!els.coursePresencePill) return;
    if (state.screen !== 'course' || !state.activeCourseId || !state.user) {
      els.coursePresencePill.classList.add('hidden');
      return;
    }
    const others = (state.onlineUsers || []).filter(function (u) {
      return u && u.user_id && u.user_id !== state.user.id;
    });
    if (others.length === 0) {
      els.coursePresencePill.classList.add('hidden');
      return;
    }
    const course = state.courses.find(function (c) { return c.id === state.activeCourseId; });
    const sigla = (course && course.sigla) || state.activeCourseId.toUpperCase();
    const inSame = others.filter(function (u) { return u.course_id === state.activeCourseId; });

    let label = '';
    let tooltip = '';
    if (inSame.length > 0) {
      label = inSame.length === 1
        ? `1 colega a estudar ${sigla}`
        : `${inSame.length} colegas a estudar ${sigla}`;
      tooltip = inSame.map(function (u) { return u.name || 'Colega'; }).join(', ');
    } else {
      label = others.length === 1
        ? '1 colega online agora'
        : `${others.length} colegas online agora`;
      tooltip = others.map(function (u) {
        return `${u.name || 'Colega'}${u.course_sigla ? ' · ' + u.course_sigla : ''}`;
      }).join(', ');
    }

    els.coursePresencePill.innerHTML = `<span class="presence-dot" aria-hidden="true"></span><span>${escapeHtml(label)}</span>`;
    els.coursePresencePill.title = tooltip;
    els.coursePresencePill.classList.remove('hidden');
  }

  /* ==================== TEMA + SIDEBAR RECOLHÍVEL ==================== */

  function toggleTheme() {
    if (window.PortalPrefs) {
      window.PortalPrefs.toggleDarkLight(function (nextPrefs, isDark) {
        schedulePrefsCloudSync(nextPrefs, isDark);
      });
    }
  }

  function updateOrderDirButton() {
    if (!els.orderDirToggle || !els.orderDirLabel) return;
    const isAsc = state.filters.orderDir === 'asc';
    els.orderDirLabel.textContent = isAsc ? 'Mais antigo' : 'Mais recente';
    els.orderDirToggle.setAttribute('aria-pressed', isAsc ? 'true' : 'false');
  }

  let prefsSyncTimer = null;
  let favSyncTimer = null;

  function schedulePrefsCloudSync(nextPrefs, isDark) {
    if (!state.user) return;
    if (prefsSyncTimer) clearTimeout(prefsSyncTimer);
    prefsSyncTimer = setTimeout(function () {
      if (!state.user) return;
      window.PortalSync.syncUserStateToCloud(state.user.id, {
        dark_mode: Boolean(isDark),
        prefs: nextPrefs,
      });
    }, 400);
  }

  function openPrefsModal() {
    if (!window.PortalPrefs || !els.prefsModal) return;
    window.PortalPrefs.renderPrefsModal(
      els.prefsModalBody,
      function (nextPrefs, isDark) {
        state.filters.orderDir = nextPrefs.defaultOrder === 'asc' ? 'asc' : 'desc';
        updateOrderDirButton();
        schedulePrefsCloudSync(nextPrefs, isDark);
        renderCurrentScreen();
      },
      {
        onExport: exportProgress,
        onImport: function () {
          els.importFileInput.value = '';
          els.importFileInput.click();
        },
        getSidebarCollapsed: function () {
          return els.appShell.classList.contains('sidebar-collapsed');
        },
        onToggleSidebarDefault: function (collapsed) {
          applySidebarCollapsed(Boolean(collapsed));
          safeSet(SIDEBAR_COLLAPSED_KEY, collapsed ? 'true' : 'false');
        },
        onDeleteMyProfile: state.user && state.profile ? handleDeleteMyProfile : null,
      }
    );
    els.prefsModal.classList.remove('hidden');
  }

  function closePrefsModal() {
    if (els.prefsModal) els.prefsModal.classList.add('hidden');
  }

  async function openPodiumModal() {
    if (!window.PortalPodium || !els.podiumModal || !els.podiumModalBody) return;
    els.podiumModalBody.innerHTML = '<div class="empty-state"><p>A calcular o pódio da turma...</p></div>';
    els.podiumModal.classList.remove('hidden');

    try {
      const [profiles, ideas, freshMats] = await Promise.all([
        window.PortalDB.getPublicProfiles().catch(function () { return state.publicProfiles || []; }),
        window.PortalPodium.fetchFeatureIdeas().catch(function () { return state.featureIdeas || []; }),
        window.PortalMaterials ? window.PortalMaterials.fetchAllMaterials().catch(function () { return state.materials; }) : Promise.resolve(state.materials),
      ]);
      if (Array.isArray(profiles)) state.publicProfiles = profiles;
      if (Array.isArray(freshMats)) state.materials = freshMats;
      state.featureIdeas = Array.isArray(ideas) ? ideas : [];
    } catch (e) {}

    const testPdfAsSims = state.materials
      .filter(function (m) { return m.section === 'testes' || m.section === 'exame'; })
      .map(function (m) {
        return {
          id: m.id,
          titulo: m.titulo,
          autor: m.author_name || '',
          authorId: m.uploaded_by || null,
          courseId: m.course_id,
        };
      });

    window.PortalPodium.renderPodiumModal(els.podiumModalBody, {
      materials: state.materials.filter(function (m) { return m.section === 'powerpoint' || m.section === 'resumos'; }),
      simulators: state.simulators.concat(testPdfAsSims),
      ideas: state.featureIdeas,
      publicProfiles: state.publicProfiles,
      currentProfile: state.profile,
    });
  }

  function closePodiumModal() {
    if (els.podiumModal) els.podiumModal.classList.add('hidden');
  }

  function getCatalogItemsForChat() {
    const items = [];
    const activeCid = state.activeCourseId;
    const courseById = new Map();
    for (let i = 0; i < state.courses.length; i++) {
      courseById.set(state.courses[i].id, state.courses[i]);
    }
    for (let i = 0; i < state.simulators.length; i++) {
      const s = state.simulators[i];
      const ex = isExamSim(s);
      items.push({
        t: ex ? 'exame' : 'testes',
        c: s.courseId,
        s: s.courseSigla || String(s.courseId || '').toUpperCase(),
        sec: ex ? 'exame' : 'testes',
        id: s.id,
        n: cleanTitle(s.titulo),
        _pri: s.courseId === activeCid ? 0 : 1,
      });
    }
    for (let i = 0; i < state.materials.length; i++) {
      const m = state.materials[i];
      const c = courseById.get(m.course_id);
      const sec = SECTION_LABELS[m.section] ? m.section : 'powerpoint';
      items.push({
        t: sec,
        k: 'mat',
        c: m.course_id,
        s: c ? c.sigla : String(m.course_id || '').toUpperCase(),
        sec: sec,
        id: m.id,
        n: m.titulo,
        _pri: m.course_id === activeCid ? 0 : 1,
      });
    }
    items.sort(function (a, b) {
      if (a._pri !== b._pri) return a._pri - b._pri;
      if (a.s !== b.s) return a.s.localeCompare(b.s, 'pt');
      return a.n.localeCompare(b.n, 'pt', { numeric: true });
    });
    return items;
  }

  function focusItemByRef(ref) {
    if (!ref || !ref.c) return;
    const isMobile = window.innerWidth < 640 || (window.innerWidth < 900 && window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    if (isMobile && window.PortalCommunity && typeof window.PortalCommunity.setChatMode === 'function') {
      window.PortalCommunity.setChatMode('closed');
    }
    openCourse(ref.c, ref.sec || null);
    if (!ref.id) return;
    setTimeout(function () {
      const candidates = document.querySelectorAll('[data-item-id]');
      let target = null;
      for (let i = 0; i < candidates.length; i++) {
        if (candidates[i].getAttribute('data-item-id') === String(ref.id)) {
          target = candidates[i];
          break;
        }
      }
      if (!target) return;
      const details = target.closest('details');
      if (details) details.open = true;
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      target.classList.remove('row-jump-highlight');
      void target.offsetWidth;
      target.classList.add('row-jump-highlight');
      setTimeout(function () { target.classList.remove('row-jump-highlight'); }, 2500);
    }, 60);
  }

  function updateNotifBadges(unreadFeed, unreadChat) {
    const label = unreadFeed > 9 ? '9+' : String(unreadFeed || '');
    [els.hubNotifBadge, els.mobileNotifBadge].forEach(function (el) {
      if (!el) return;
      el.textContent = label;
      el.classList.toggle('hidden', !unreadFeed);
    });
    if (els.mnavCountChat) {
      const cLabel = unreadChat > 9 ? '9+' : String(unreadChat || '');
      els.mnavCountChat.textContent = cLabel;
      els.mnavCountChat.classList.toggle('hidden', !unreadChat);
    }
  }

  function applySidebarCollapsed(collapsed) {
    els.appShell.classList.toggle('sidebar-collapsed', collapsed);
    els.sidebarToggle.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  }

  function toggleSidebarCollapse() {
    const next = !els.appShell.classList.contains('sidebar-collapsed');
    state.manualSidebarOverride = true;
    applySidebarCollapsed(next);
    safeSet(SIDEBAR_COLLAPSED_KEY, next ? 'true' : 'false');
  }

  function syncDesktopSplitRail() {
    const isDesktopMouse = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (!isDesktopMouse) return;
    const isSplit = window.innerWidth >= 640 && window.innerWidth <= 1040;
    if (isSplit) {
      if (!state.manualSidebarOverride) {
        applySidebarCollapsed(true);
      }
    } else {
      state.manualSidebarOverride = false;
      applySidebarCollapsed(safeGet(SIDEBAR_COLLAPSED_KEY) === 'true');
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

  /* ==================== AVATAR BUILDER (COR + EMOJI LIVRES + FOTO) ==================== */

  function setupAvatarBuilder(targetObj, previewEl, colorPaletteEl, colorCustomEl, emojiPaletteEl, emojiCustomEl, photoBtn, photoClear, photoInput) {
    function refreshPreview() {
      renderAvatarInto(previewEl, {
        avatar_bg: targetObj.bg,
        avatar_emoji: targetObj.emoji,
        avatar_img: targetObj.img,
        display_name: 'Pré-visualização',
      });
      photoClear.classList.toggle('hidden', !targetObj.img);

      if (/^#[0-9a-f]{6}$/i.test(targetObj.bg || '')) {
        colorCustomEl.value = targetObj.bg;
      }

      colorPaletteEl.querySelectorAll('.color-swatch').forEach(function (btn) {
        btn.classList.toggle('active', btn.getAttribute('data-color').toLowerCase() === String(targetObj.bg || '').toLowerCase());
      });

      const isPresetEmoji = AVATAR_EMOJIS.includes(targetObj.emoji);
      emojiPaletteEl.querySelectorAll('.emoji-btn').forEach(function (btn) {
        btn.classList.toggle('active', !targetObj.img && btn.getAttribute('data-emoji') === targetObj.emoji);
      });

      if (document.activeElement !== emojiCustomEl) {
        emojiCustomEl.value = !targetObj.img && !isPresetEmoji ? (targetObj.emoji || '') : '';
      }
    }

    colorPaletteEl.innerHTML = AVATAR_COLORS.map(function (hex) {
      return `<button type="button" class="color-swatch" data-color="${hex}" style="background-color:${hex};" aria-label="Cor ${hex}"></button>`;
    }).join('');

    emojiPaletteEl.innerHTML = AVATAR_EMOJIS.map(function (em) {
      return `<button type="button" class="emoji-btn" data-emoji="${em}">${em}</button>`;
    }).join('');

    colorPaletteEl.addEventListener('click', function (e) {
      const btn = e.target.closest('.color-swatch');
      if (!btn) return;
      targetObj.bg = btn.getAttribute('data-color');
      refreshPreview();
    });

    colorCustomEl.addEventListener('input', function (e) {
      targetObj.bg = e.target.value;
      refreshPreview();
    });

    emojiPaletteEl.addEventListener('click', function (e) {
      const btn = e.target.closest('.emoji-btn');
      if (!btn) return;
      targetObj.emoji = btn.getAttribute('data-emoji');
      targetObj.img = null;
      emojiCustomEl.value = '';
      refreshPreview();
    });

    emojiCustomEl.addEventListener('input', function (e) {
      const grapheme = extractFirstGrapheme(e.target.value);
      if (grapheme) {
        targetObj.emoji = grapheme;
        targetObj.img = null;
        refreshPreview();
      }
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

  /* ==================== ECRÃ 1 · AUTH GATE ==================== */

  function showGateView(which) {
    els.gateProfilesView.classList.toggle('hidden', which !== 'profiles');
    els.gateLoginView.classList.toggle('hidden', which !== 'login');
    els.gateSignupView.classList.toggle('hidden', which !== 'signup');
    els.loginError.classList.add('hidden');
    els.signupError.classList.add('hidden');
    const activeView = which === 'login'
      ? els.gateLoginView
      : which === 'signup'
        ? els.gateSignupView
        : els.gateProfilesView;
    triggerOnceAnim(activeView, 'is-view-enter', 380);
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
      els.profilesGrid.querySelectorAll('.profile-tile').forEach(function (tile, idx) {
        tile.style.setProperty('--tile-i', String(Math.min(idx, 7)));
      });
      triggerOnceAnim(els.profilesGrid, 'is-stagger-in', 620);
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
    setTimeout(function () { try { els.loginPassword.focus({ preventScroll: true }); } catch (e) { els.loginPassword.focus(); } }, 30);
  }

  function openSignupForm() {
    state.signupAvatar.bg = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
    state.signupAvatar.emoji = AVATAR_EMOJIS[Math.floor(Math.random() * AVATAR_EMOJIS.length)];
    state.signupAvatar.img = null;
    els.signupForm.reset();
    els.signupUsernameHint.textContent = 'Identificador: —';
    refreshSignupAvatar();
    showGateView('signup');
    setTimeout(function () { try { els.signupName.focus({ preventScroll: true }); } catch (e) { els.signupName.focus(); } }, 30);
  }

  function renderUserIdentity() {
    if (!state.profile) return;
    const isAdmin = state.profile.role === 'admin';

    // Hub chip
    renderAvatarInto(els.hubUserAvatar, state.profile);
    els.hubUserName.textContent = state.profile.display_name;
    els.hubAdminBtn.classList.toggle('hidden', !isAdmin);

    // Sidebar user card
    renderAvatarInto(els.sidebarUserAvatar, state.profile);
    els.sidebarUserName.textContent = state.profile.display_name;
    els.sidebarUserHandle.textContent = `@${state.profile.username}`;
    els.sidebarAdminBadge.classList.toggle('hidden', !isAdmin);
    els.navAdminBtn.classList.toggle('hidden', !isAdmin);
  }

  async function enterAuthenticatedApp(session, options) {
    const opts = options || {};
    state.user = session.user;

    let loadedProfile = null;
    if (window.PortalDB && navigator.onLine !== false) {
      try {
        loadedProfile = await window.PortalDB.getMyProfile(session.user.id);
      } catch (e) {
        console.warn('Falha ao obter perfil online, a usar cache local:', e && e.message ? e.message : e);
      }
    }
    if (!loadedProfile) {
      try {
        const rawCached = safeGet('portal_cached_profile');
        const parsedCached = rawCached ? JSON.parse(rawCached) : null;
        if (parsedCached && parsedCached.id === session.user.id) {
          loadedProfile = parsedCached;
        }
      } catch (e) {}
    }
    if (!loadedProfile) {
      const md = (session.user && session.user.user_metadata) || {};
      loadedProfile = {
        id: session.user.id,
        username: md.username || 'estudante',
        display_name: md.display_name || md.username || 'Estudante',
        avatar_bg: md.avatar_bg || '#2563eb',
        avatar_emoji: md.avatar_emoji || '🎓',
        avatar_img: null,
        role: 'student',
      };
    }
    state.profile = loadedProfile;
    safeSet('portal_cached_profile', JSON.stringify(state.profile));

    const flushRes = await window.PortalSync.flushOfflineQueue(session.user.id, state.simulators).catch(function () {
      return { flushed: 0, remaining: 0 };
    });
    const [, matsLoaded, votesLoaded, ideasLoaded, pubProfsLoaded, noticesLoaded] = await Promise.all([
      window.PortalSync.hydrateSessionData(session.user.id, state.simulators).catch(function (err) {
        console.warn('Hidratação offline (a usar dados locais):', err && err.message ? err.message : err);
      }),
      window.PortalMaterials
        ? window.PortalMaterials.fetchAllMaterials().catch(function (err) {
            console.warn('Erro ao carregar materiais:', err.message);
            return [];
          })
        : Promise.resolve([]),
      window.PortalMaterials && typeof window.PortalMaterials.fetchMaterialVotes === 'function'
        ? window.PortalMaterials.fetchMaterialVotes().catch(function () { return []; })
        : Promise.resolve([]),
      window.PortalPodium
        ? window.PortalPodium.fetchFeatureIdeas().catch(function () { return []; })
        : Promise.resolve([]),
      (window.PortalDB && (!state.publicProfiles || state.publicProfiles.length === 0))
        ? window.PortalDB.getPublicProfiles().catch(function () { return []; })
        : Promise.resolve(state.publicProfiles),
      fetchCourseNotices(),
    ]);
    state.materials = Array.isArray(matsLoaded) ? matsLoaded : [];
    state.materialVotes = Array.isArray(votesLoaded) ? votesLoaded : [];
    state.featureIdeas = Array.isArray(ideasLoaded) ? ideasLoaded : [];
    state.courseNotices = noticesLoaded || {};
    if (flushRes && flushRes.flushed > 0) {
      showToast(`${flushRes.flushed} ${flushRes.flushed === 1 ? 'simulador offline sincronizado' : 'simuladores offline sincronizados'} na nuvem ✓`);
    }
    if (Array.isArray(pubProfsLoaded) && pubProfsLoaded.length > 0) {
      state.publicProfiles = pubProfsLoaded;
    }
    if (window.PortalCommunity) {
      window.PortalCommunity.initSession({
        userId: session.user.id,
        currentProfile: state.profile,
        publicProfiles: state.publicProfiles,
        showToast,
        onUnreadChange: updateNotifBadges,
        onNavigateCourse: function (courseId, section) {
          openCourse(courseId, section || null);
        },
        onOpenRef: focusItemByRef,
        onPresenceChange: function (list) {
          state.onlineUsers = Array.isArray(list) ? list : [];
          renderCoursePresencePill();
        },
        getCatalogItems: getCatalogItemsForChat,
      });
    }

    // Sincronizar tema hidratado (mantendo escuro por omissão)
    if (window.PortalPrefs) {
      const loadedPrefs = window.PortalPrefs.applyPrefs();
      state.filters.orderDir = loadedPrefs.defaultOrder === 'asc' ? 'asc' : 'desc';
      updateOrderDirButton();
    }

    state.favorites = loadFavorites();
    state.matFavorites = loadPrefSet('matFavorites');
    state.matSeen = loadPrefSet('matSeen');
    syncOfflineBanner();
    state.admin.loaded = false;
    renderUserIdentity();

    // Se veio de um link direto partilhado (WhatsApp/Chat) antes de fazer login, voltar logo para lá
    const postLoginUrl = sessionGet('portal_post_login_redirect');
    if (postLoginUrl) {
      sessionRemove('portal_post_login_redirect');
      try {
        const parsedTarget = new URL(postLoginUrl, window.location.href);
        if (parsedTarget.origin === window.location.origin && /\/(simulador|material)\.html$/i.test(parsedTarget.pathname)) {
          window.location.replace(parsedTarget.href);
          return;
        }
      } catch (e) {}
    }

    // Links diretos para uma cadeira/secção (?course=...&section=...) têm prioridade mesmo após login
    const urlParams = new URLSearchParams(window.location.search);
    const paramCourse = urlParams.get("course");
    const paramSection = urlParams.get("section");
    if (paramCourse && state.courses.some(function (c) { return c.id === paramCourse; })) {
      try { window.history.replaceState(null, "", window.location.pathname); } catch (e) {}
      openCourse(paramCourse, paramSection || null);
      return;
    }

    // Restaurar exatamente a janela/aba onde o utilizador estava antes do F5 ou Ctrl+Shift+R
    if (opts.freshLogin) {
      openHub();
      return;
    }

    const savedScreen = sessionGet(SESSION_SCREEN_KEY);
    const savedCourseId = sessionGet(SESSION_COURSE_KEY);
    const savedSec = sessionGet(SESSION_SECTION_KEY);
    const savedCourseExists =
      savedCourseId &&
      state.courses.some(function (c) { return c.id === savedCourseId; });

    if (savedScreen === 'admin' && state.profile && state.profile.role === 'admin') {
      const savedTab = sessionGet(SESSION_ADMIN_TAB_KEY);
      const savedReturn = sessionGet(SESSION_ADMIN_RETURN_KEY);
      if (savedTab && VALID_ADMIN_TABS.has(savedTab)) {
        state.admin.tab = savedTab;
      }
      if (savedCourseExists) {
        state.activeCourseId = savedCourseId;
        if (savedSec && SECTION_LABELS[savedSec]) state.activeSection = savedSec;
      }
      openAdmin(savedReturn === 'course' && savedCourseExists ? 'course' : 'hub');
    } else if (savedScreen === 'hub') {
      openHub();
    } else if (savedCourseExists) {
      openCourse(savedCourseId, savedSec || null);
    } else {
      openHub();
    }
  }

  async function handleLogout() {
    try {
      await window.PortalDB.signOut();
    } catch (e) {}

    window.PortalSync.clearUserLocalData(state.simulators);
    sessionRemove(SESSION_SCREEN_KEY);
    sessionRemove(SESSION_COURSE_KEY);
    sessionRemove(SESSION_SECTION_KEY);
    sessionRemove(SESSION_ADMIN_TAB_KEY);
    sessionRemove(SESSION_ADMIN_RETURN_KEY);

    state.user = null;
    state.profile = null;
    state.activeCourseId = null;
    state.hubSemester = 1;
    state.onlineUsers = [];
    state.favorites = new Set();
    state.matFavorites = new Set();
    state.matSeen = new Set();
    state.materials = [];
    state.materialVotes = [];
    if (U.safeRemove) {
      U.safeRemove('portal_mat_favs');
      U.safeRemove('portal_mat_seen');
      U.safeRemove('portal_cached_profile');
    }
    // Remover matFavorites/matSeen de portal_prefs para não vazar para a conta seguinte no mesmo browser
    try {
      const rawP = safeGet('portal_prefs');
      if (rawP) {
        const objP = JSON.parse(rawP);
        if (objP && typeof objP === 'object') {
          delete objP.matFavorites;
          delete objP.matSeen;
          safeSet('portal_prefs', JSON.stringify(objP));
          if (window.PortalPrefs && typeof window.PortalPrefs.invalidateCache === 'function') {
            window.PortalPrefs.invalidateCache();
          }
        }
      }
    } catch (e) {}
    if (window.PortalCommunity) window.PortalCommunity.disconnect();
    updateNotifBadges(0);
    state.admin.loaded = false;
    state.admin.profiles = [];
    state.admin.attempts = [];

    closeMobileSidebar();
    setScreen('auth');
    showGateView('profiles');
    await renderNetflixProfiles();
  }

  async function handleDeleteMyProfile() {
    if (!state.user || !state.profile) return;
    const uname = state.profile.username;
    const typed = window.prompt(
      `ATENÇÃO: Esta ação elimina permanentemente o teu perfil "@${uname}" e o teu histórico pessoal de tentativas.\n\n` +
      `Escreve "${uname}" para confirmar:`
    );
    if (typed === null) return;
    if (typed.trim().toLowerCase() !== uname.toLowerCase()) {
      showToast('Eliminação cancelada (identificador não corresponde).');
      return;
    }

    try {
      await window.PortalDB.deleteProfile(state.user.id);
      if (window.PortalSync && typeof window.PortalSync.clearOfflineQueueForUser === 'function') {
        window.PortalSync.clearOfflineQueueForUser(state.user.id);
      }
      closePrefsModal();
      await handleLogout();
      showToast('Perfil eliminado permanentemente ✓');
    } catch (err) {
      showToast(err.message || 'Não foi possível eliminar o perfil.');
    }
  }

  /* ==================== ESTATÍSTICAS E FAVORITOS ==================== */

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

  function syncOfflineBanner() {
    if (!els.offlineBanner) return;
    const offline = navigator.onLine === false;
    const pending = (state.user && window.PortalSync && typeof window.PortalSync.getOfflineQueueCount === 'function')
      ? window.PortalSync.getOfflineQueueCount(state.user.id)
      : 0;
    if (!offline && pending <= 0) {
      els.offlineBanner.classList.add('hidden');
      return;
    }
    els.offlineBanner.textContent = offline
      ? (pending > 0
          ? `✈ Modo offline · ${pending} ${pending === 1 ? 'simulador por sincronizar' : 'simuladores por sincronizar'} (simuladores já abertos funcionam normalmente)`
          : '✈ Sem ligação à internet — simuladores já abertos continuam a funcionar offline')
      : `⏳ ${pending} ${pending === 1 ? 'simulador offline por sincronizar' : 'simuladores offline por sincronizar'}`;
    els.offlineBanner.classList.remove('hidden');
  }

  function loadPrefSet(prefField) {
    const out = new Set();
    try {
      const p = getPrefs();
      if (p && Array.isArray(p[prefField])) {
        p[prefField].forEach(function (x) { out.add(String(x)); });
      }
    } catch (e) {}
    return out;
  }

  function persistMaterialUserState() {
    const favArr = Array.from(state.matFavorites);
    const seenArr = Array.from(state.matSeen);
    if (window.PortalPrefs) {
      const cur = window.PortalPrefs.loadPrefs();
      const next = Object.assign({}, cur, { matFavorites: favArr, matSeen: seenArr });
      safeSet('portal_prefs', JSON.stringify(next));
      if (typeof window.PortalPrefs.invalidateCache === 'function') window.PortalPrefs.invalidateCache();
      schedulePrefsCloudSync(next, document.documentElement.classList.contains('dark-mode'));
    }
  }

  function loadFavorites() {
    const raw = safeGet(FAVORITES_KEY);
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
    safeSet(FAVORITES_KEY, JSON.stringify(arr));
    if (state.user) {
      if (favSyncTimer) clearTimeout(favSyncTimer);
      favSyncTimer = setTimeout(function () {
        if (state.user) window.PortalSync.syncUserStateToCloud(state.user.id, { favorites: arr });
      }, 400);
    }
  }

  function toggleFavorite(simId) {
    const id = String(simId);
    if (state.favorites.has(id)) state.favorites.delete(id);
    else state.favorites.add(id);
    saveFavorites();
    renderCurrentScreen();
  }

  function recordLastOpened(sim) {
    const payload = { id: sim.id, courseId: sim.courseId, timestamp: Date.now() };
    safeSet(LAST_OPENED_KEY, JSON.stringify(payload));
    state.continueDismissed = false;
    if (state.user) {
      window.PortalSync.syncUserStateToCloud(state.user.id, { last_opened: payload });
    }
  }

  function loadLastOpened() {
    const raw = safeGet(LAST_OPENED_KEY);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      return parsed && parsed.id ? parsed : null;
    } catch (e) {
      return null;
    }
  }

  function getEnrichedSimulators() {
    return state.simulators.map(function (sim) {
      return Object.assign({}, sim, { stats: getSimulatorStats(sim) });
    });
  }

  /* ==================== ECRÃ 2 · HUB DE CADEIRAS ==================== */

  function openHub() {
    state.activeCourseId = null;
    sessionSet(SESSION_SCREEN_KEY, 'hub');
    sessionRemove(SESSION_COURSE_KEY);
    sessionRemove(SESSION_SECTION_KEY);
    sessionRemove(SESSION_ADMIN_TAB_KEY);
    sessionRemove(SESSION_ADMIN_RETURN_KEY);
    closeMobileSidebar();
    setScreen('hub');
    renderHub();
    if (els.coursesGrid) {
      els.coursesGrid.querySelectorAll('.course-tile').forEach(function (tile, idx) {
        tile.style.setProperty('--tile-i', String(Math.min(idx, 6)));
      });
      triggerOnceAnim(els.coursesGrid, 'is-stagger-in', 580);
    }
    if (els.hubTimeline && !els.hubTimeline.classList.contains('hidden')) {
      triggerOnceAnim(els.hubTimeline, 'is-stagger-in', 540);
    }
  }

  function readCachedCourseNotices() {
    try {
      const raw = safeGet(COURSE_NOTICES_CACHE_KEY);
      const obj = raw ? JSON.parse(raw) : null;
      return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {};
    } catch (e) {
      return {};
    }
  }

  function writeCachedCourseNotices(mapObj) {
    safeSet(COURSE_NOTICES_CACHE_KEY, JSON.stringify(mapObj || {}));
  }

  function getActiveCourseNotice(courseId) {
    const entry = state.courseNotices && state.courseNotices[courseId];
    if (!entry || !entry.active) return null;
    const msg = String(entry.message || '').trim();
    return msg || DEFAULT_COURSE_NOTICE;
  }

  async function fetchCourseNotices() {
    if (!window.PortalDB || navigator.onLine === false) {
      return readCachedCourseNotices();
    }
    try {
      const { data, error } = await window.PortalDB.client
        .from('course_notices')
        .select('course_id, message, active');
      if (error) {
        if (/course_notices|does not exist|schema cache/i.test(error.message || '')) {
          return readCachedCourseNotices();
        }
        console.warn('Aviso ao carregar course_notices:', error.message);
        return readCachedCourseNotices();
      }
      const map = {};
      (data || []).forEach(function (row) {
        if (row && row.course_id) {
          map[row.course_id] = {
            message: String(row.message || DEFAULT_COURSE_NOTICE).trim() || DEFAULT_COURSE_NOTICE,
            active: Boolean(row.active),
          };
        }
      });
      writeCachedCourseNotices(map);
      return map;
    } catch (e) {
      return readCachedCourseNotices();
    }
  }

  async function saveCourseNotice(courseId, active, customMessage) {
    if (!window.PortalDB || !state.user) {
      throw new Error('Ligação ao Supabase necessária para atualizar avisos.');
    }
    const prev = state.courseNotices && state.courseNotices[courseId];
    const finalMsg = String(
      customMessage !== undefined ? customMessage : ((prev && prev.message) || DEFAULT_COURSE_NOTICE)
    ).trim().slice(0, 40) || DEFAULT_COURSE_NOTICE;

    const { data, error } = await window.PortalDB.client
      .from('course_notices')
      .upsert(
        {
          course_id: courseId,
          message: finalMsg,
          active: Boolean(active),
          updated_by: state.user.id,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'course_id' }
      )
      .select('course_id, message, active')
      .single();

    if (error) {
      if (/course_notices|does not exist|schema cache/i.test(error.message || '')) {
        throw new Error('Executa "supabase/sql/fase9_course_notices_v33.sql" no Supabase SQL Editor primeiro.');
      }
      throw error;
    }

    state.courseNotices = Object.assign({}, state.courseNotices || {});
    state.courseNotices[courseId] = {
      message: (data && data.message) || finalMsg,
      active: Boolean(data ? data.active : active),
    };
    writeCachedCourseNotices(state.courseNotices);
    return state.courseNotices[courseId];
  }

  function renderHub() {
    const isSem2 = state.hubSemester === 2;
    if (els.hubSemSub) {
      els.hubSemSub.classList.remove('hidden');
      els.hubSemSub.classList.toggle('is-sem-inactive', !isSem2);
      els.hubSemSub.setAttribute('aria-hidden', isSem2 ? 'false' : 'true');
    }
    if (els.hubSemPrev) els.hubSemPrev.classList.toggle('hidden', !isSem2);
    if (els.hubSemNext) els.hubSemNext.classList.toggle('hidden', isSem2);

    if (isSem2) {
      els.coursesGrid.innerHTML = SEM2_PREVIEW_COURSES.map(function (c) {
        return `
          <div class="course-tile is-empty is-sem2-locked" role="group" aria-disabled="true" title="${escapeHtml(c.nome)} · 2.º Semestre (em breve)">
            <span class="course-tile-box">
              <span class="course-tile-sigla">${escapeHtml(c.sigla)}</span>
              <span class="course-tile-tag">2.º Sem.</span>
            </span>
            <span class="course-tile-name">${escapeHtml(c.nome)}</span>
          </div>
        `;
      }).join('');
      if (els.hubTimeline) els.hubTimeline.classList.add('hidden');
      return;
    }

    const enriched = getEnrichedSimulators();

    if (state.courses.length === 0) {
      els.coursesGrid.innerHTML = '<div class="empty-state"><p>Nenhuma cadeira configurada em data/courses.json.</p></div>';
      return;
    }

    let html = '';
    for (let i = 0; i < state.courses.length; i++) {
      const c = state.courses[i];
      const sims = enriched.filter(function (s) { return s.courseId === c.id; });
      const mats = state.materials.filter(function (m) { return m.course_id === c.id; });
      const total = sims.length;
      const matTotal = mats.length;
      const color = escapeHtml(c.cor || '#2563eb');
      const noticeMsg = getActiveCourseNotice(c.id);
      const noticeCls = noticeMsg ? ' has-help-notice' : '';
      const noticeBadgeHtml = noticeMsg
        ? `<span class="course-help-badge" aria-label="Aviso: ${escapeHtml(noticeMsg)}">⚠ ${escapeHtml(noticeMsg)}</span>`
        : '';
      const noticeTitleAttr = noticeMsg
        ? ` title="${escapeHtml(noticeMsg)} — clica para ajudar a adicionar PowerPoints, resumos ou testes!"`
        : '';

      if (total === 0 && matTotal === 0) {
        html += `
          <button type="button" class="course-tile is-empty is-collaborative${noticeCls}" data-course-id="${escapeHtml(c.id)}" title="${escapeHtml(noticeMsg ? `${noticeMsg} — clica para ajudar a adicionar PowerPoints, resumos ou testes!` : 'Sem conteúdos ainda — clica para partilhar os primeiros materiais')}" style="--course-color:${color};">
            ${noticeBadgeHtml}
            <span class="course-tile-box">
              <span class="course-tile-sigla">${escapeHtml(c.sigla)}</span>
              <span class="course-tile-tag">+ Contribuir</span>
            </span>
            <span class="course-tile-name">${escapeHtml(c.nome)}</span>
          </button>
        `;
      } else if (total === 0 && matTotal > 0) {
        html += `
          <button type="button" class="course-tile${noticeCls}" data-course-id="${escapeHtml(c.id)}"${noticeTitleAttr} style="--course-color:${color};">
            ${noticeBadgeHtml}
            <span class="course-tile-box">
              <span class="course-tile-sigla">${escapeHtml(c.sigla)}</span>
              <span class="course-tile-progress">
                <span class="course-tile-count">${matTotal} ${matTotal === 1 ? 'material' : 'materiais'}</span>
              </span>
            </span>
            <span class="course-tile-name">${escapeHtml(c.nome)}</span>
          </button>
        `;
      } else {
        const simLabel = total === 1 ? '1 simulador' : `${total} simuladores`;
        const subTxt = matTotal > 0
          ? `${total} sim. · ${matTotal} mat.`
          : simLabel;
        html += `
          <button type="button" class="course-tile${noticeCls}" data-course-id="${escapeHtml(c.id)}"${noticeTitleAttr} style="--course-color:${color};">
            ${noticeBadgeHtml}
            <span class="course-tile-box">
              <span class="course-tile-sigla">${escapeHtml(c.sigla)}</span>
              <span class="course-tile-progress">
                <span class="course-tile-count">${subTxt}</span>
              </span>
            </span>
            <span class="course-tile-name">${escapeHtml(c.nome)}</span>
          </button>
        `;
      }
    }

    els.coursesGrid.innerHTML = html;
    renderHubTimeline();
  }

  function renderHubTimeline() {
    if (!els.hubTimeline) return;
    const rawList = Array.isArray(state.timeline) ? state.timeline : [];
    const now = new Date();
    const nowMs = now.getTime();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const dayMs = 24 * 60 * 60 * 1000;
    const MONTHS_PT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

    const courseById = new Map();
    for (let i = 0; i < state.courses.length; i++) {
      courseById.set(state.courses[i].id, state.courses[i]);
    }

    const upcoming = rawList
      .map(function (ev) {
        const dt = new Date(ev.date);
        if (isNaN(dt.getTime())) return null;
        return Object.assign({}, ev, { _dt: dt, _ms: dt.getTime() });
      })
      .filter(function (ev) {
        // Mantém a avaliação visível até 3 horas após a hora de início
        return ev && (ev._ms + 3 * 60 * 60 * 1000) >= nowMs;
      })
      .sort(function (x, y) {
        return x._ms - y._ms;
      });

    if (upcoming.length === 0) {
      els.hubTimeline.innerHTML = '';
      els.hubTimeline.classList.add('hidden');
      return;
    }

    const firstEv = upcoming[0];
    const firstDayStart = new Date(firstEv._dt.getFullYear(), firstEv._dt.getMonth(), firstEv._dt.getDate()).getTime();
    const firstDiffDays = Math.round((firstDayStart - todayStart) / dayMs);
    const firstCourse = courseById.get(firstEv.courseId);
    const firstSigla = (firstCourse && firstCourse.sigla) || String(firstEv.courseId || '').toUpperCase();
    const firstSummary = firstDiffDays <= 0
      ? `Próxima: <strong>${escapeHtml(firstSigla)}</strong> hoje`
      : firstDiffDays === 1
        ? `Próxima: <strong>${escapeHtml(firstSigla)}</strong> amanhã`
        : `Próxima: <strong>${escapeHtml(firstSigla)}</strong> em ${firstDiffDays} dias`;

    const itemsHtml = upcoming.map(function (ev, idx) {
      const c = courseById.get(ev.courseId);
      const sigla = (c && c.sigla) || String(ev.courseId || '').toUpperCase();
      const rawColor = (c && c.cor) || '#2563eb';
      const color = /^#[0-9a-f]{6}$/i.test(rawColor) ? rawColor : '#2563eb';

      const d = ev._dt;
      const dayNum = String(d.getDate()).padStart(2, '0');
      const monthTxt = MONTHS_PT[d.getMonth()] || '';
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      const dateStr = `${dayNum} ${monthTxt} · ${hh}:${mm}`;

      const evDayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
      const diffDays = Math.round((evDayStart - todayStart) / dayMs);

      let cdLabel = '';
      let stateCls = idx === 0 ? ' is-next' : '';
      if (diffDays <= 0) {
        cdLabel = ev._ms <= nowMs ? 'Agora' : 'Hoje';
        stateCls += ' is-today';
      } else if (diffDays === 1) {
        cdLabel = 'Amanhã';
        stateCls += ' is-soon';
      } else {
        cdLabel = `em ${diffDays}d`;
        if (diffDays <= 5) stateCls += ' is-soon';
      }

      const fullTitle = ev.nota ? `${ev.titulo} (${ev.nota})` : ev.titulo;
      return `
        <button type="button" class="htl-item${stateCls}" data-tl-course="${escapeHtml(ev.courseId)}" data-tl-section="${escapeHtml(ev.section || '')}" style="--ev-color:${escapeHtml(color)};" title="Abrir ${escapeHtml(sigla)} — ${escapeHtml(fullTitle)} (${escapeHtml(dateStr)})">
          <span class="htl-dot" aria-hidden="true"></span>
          <span class="htl-card">
            <span class="htl-card-top">
              <span class="htl-datetime">${escapeHtml(dateStr)}</span>
              <span class="htl-countdown">${escapeHtml(cdLabel)}</span>
            </span>
            <span class="htl-card-body">
              <strong class="htl-course">${escapeHtml(sigla)}</strong>
              <span class="htl-name">${escapeHtml(ev.titulo)}${ev.nota ? ` · ${escapeHtml(ev.nota)}` : ''}</span>
            </span>
          </span>
        </button>
      `;
    }).join('');

    els.hubTimeline.innerHTML = `
      <div class="htl-head">
        <span class="htl-title"><svg class="icon" aria-hidden="true"><use href="#i-clock"></use></svg>Próximas avaliações</span>
        <span class="htl-summary">${firstSummary}</span>
      </div>
      <div class="htl-track">${itemsHtml}</div>
    `;
    els.hubTimeline.classList.remove('hidden');
  }

  /* ==================== ECRÃ 3 · PÁGINA DA CADEIRA ==================== */

  function openCourse(courseId, preferredSection) {
    const course = state.courses.find(function (c) { return c.id === courseId; });
    if (!course) {
      openHub();
      return;
    }

    const courseSims = state.simulators.filter(function (s) { return s.courseId === courseId; });
    const courseMats = state.materials.filter(function (m) { return m.course_id === courseId; });
    // Fase 3A/3B: qualquer aluno autenticado pode entrar em cadeiras vazias para contribuir
    state.activeCourseId = courseId;
    state.inlinePublisherKey = '';
    clearInlinePdfQueue();
    state.continueDismissed = false;
    resetFiltersState();

    // Regra configurável ou inteligente: Testes -> Exame -> PowerPoint -> Resumos
    const prefDefaultSec = getPrefs().defaultSection;
    if (preferredSection && SECTION_LABELS[preferredSection]) {
      state.activeSection = preferredSection;
    } else if (prefDefaultSec && prefDefaultSec !== 'auto' && SECTION_LABELS[prefDefaultSec]) {
      state.activeSection = prefDefaultSec;
    } else {
      const hasTestes = courseSims.some(function (s) { return !isExamSim(s); }) || courseMats.some(function (m) { return m.section === 'testes'; });
      const hasExame = courseSims.some(function (s) { return isExamSim(s); }) || courseMats.some(function (m) { return m.section === 'exame'; });
      const hasPP = courseMats.some(function (m) { return m.section === 'powerpoint'; });
      const hasRes = courseMats.some(function (m) { return m.section === 'resumos'; });
      if (hasTestes) state.activeSection = 'testes';
      else if (hasExame) state.activeSection = 'exame';
      else if (hasPP) state.activeSection = 'powerpoint';
      else if (hasRes) state.activeSection = 'resumos';
      else state.activeSection = 'powerpoint';
    }

    sessionSet(SESSION_SCREEN_KEY, 'course');
    sessionSet(SESSION_COURSE_KEY, state.activeCourseId);
    sessionSet(SESSION_SECTION_KEY, state.activeSection);

    if (!state._fromPopstate) {
      try {
        const method = state.screen === 'course' ? 'replaceState' : 'pushState';
        window.history[method]({ ltdiaScreen: 'course', courseId: state.activeCourseId }, '', window.location.pathname);
      } catch (e) {}
    }
    setScreen('course');
    renderCourseView();
  }

  function setCourseSection(section) {
    if (!SECTION_LABELS[section]) return;
    const changed = state.activeSection !== section;
    state.activeSection = section;
    sessionSet(SESSION_SECTION_KEY, section);
    clearInlinePdfQueue();
    resetFiltersState();
    closeMobileSidebar();
    renderCourseView();
    if (changed) {
      const wsEl = (section === 'powerpoint' || section === 'resumos')
        ? els.materialsWorkspace
        : els.studentWorkspace;
      triggerOnceAnim(wsEl, 'is-section-enter', 340);
    }
  }

  function resetFiltersState() {
    state.filters.tipo = 'all';
    state.filters.search = '';
    state.filters.sort = 'default';
    state.filters.onlyFavorites = false;
    els.searchInput.value = '';
    els.filterTipo.value = 'all';
    els.sortSelect.value = 'default';
    els.favoritesToggle.classList.remove('active');
    els.favoritesToggle.setAttribute('aria-pressed', 'false');
    state.filters.orderDir = window.PortalPrefs && window.PortalPrefs.loadPrefs().defaultOrder === 'asc' ? 'asc' : 'desc';
    updateOrderDirButton();
  }

  function renderCourseSidebar(course, testesCount, exameCount, ppCount, resCount) {
    els.sidebarCourse.style.setProperty('--course-color', course.cor || '#2563eb');
    els.sidebarCourseSigla.textContent = course.sigla;
    els.sidebarCourseName.textContent = course.nome;
    if (els.navCountPowerpoint) els.navCountPowerpoint.textContent = String(ppCount || 0);
    if (els.navCountResumos) els.navCountResumos.textContent = String(resCount || 0);
    els.navCountTestes.textContent = String(testesCount);
    els.navCountExame.textContent = String(exameCount);

    for (let i = 0; i < els.sectionNavBtns.length; i++) {
      const btn = els.sectionNavBtns[i];
      const isActive = btn.getAttribute('data-section') === state.activeSection;
      btn.classList.toggle('active', isActive);
      if (isActive) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    }

    if (els.mobileCoursePill) {
      els.mobileCoursePill.textContent = course.sigla;
      els.mobileCoursePill.style.setProperty('--course-color', course.cor || '#2563eb');
      els.mobileCoursePill.classList.remove('hidden');
    }
    if (els.mnavCountPowerpoint) els.mnavCountPowerpoint.textContent = String(ppCount || 0);
    if (els.mnavCountResumos) els.mnavCountResumos.textContent = String(resCount || 0);
    if (els.mnavCountTestes) els.mnavCountTestes.textContent = String(testesCount);
    if (els.mnavCountExame) els.mnavCountExame.textContent = String(exameCount);

    if (els.mobileNavSectionBtns) {
      for (let i = 0; i < els.mobileNavSectionBtns.length; i++) {
        const mbtn = els.mobileNavSectionBtns[i];
        const mActive = mbtn.getAttribute('data-section') === state.activeSection;
        mbtn.classList.toggle('active', mActive);
        if (mActive) mbtn.setAttribute('aria-current', 'page');
        else mbtn.removeAttribute('aria-current');
      }
    }
  }

  function renderContinueBannerForCourse(courseSims) {
    const prefs = getPrefs();
    if (state.continueDismissed || prefs.showContinueBanner === false) {
      els.continueBanner.classList.add('hidden');
      return;
    }
    const last = loadLastOpened();
    if (!last) {
      els.continueBanner.classList.add('hidden');
      return;
    }
    const sim = courseSims.find(function (s) { return s.id === last.id; });
    if (!sim) {
      els.continueBanner.classList.add('hidden');
      return;
    }

    const st = sim.stats;
    const scoreText =
      st.attemptsCount > 0
        ? `Melhor nota: ${formatPctScore(st.bestPct)}`
        : 'Por iniciar';

    els.continueTitle.textContent = cleanTitle(sim.titulo);
    els.continueMeta.textContent = `${sim.teste || sim.courseSigla} · ${scoreText}`;
    els.continueLink.href = getSimulatorUrl(sim);
    if (prefs.openSimNewTab) {
      els.continueLink.setAttribute('target', '_blank');
      els.continueLink.setAttribute('rel', 'noopener noreferrer');
    } else {
      els.continueLink.removeAttribute('target');
      els.continueLink.removeAttribute('rel');
    }
    els.continueLink.onclick = function () { recordLastOpened(sim); };
    els.continueBanner.classList.remove('hidden');
  }

  function renderKpis(sectionSims, sectionPdfs) {
    let completed = 0;
    let attempts = 0;
    let bestPctSum = 0;
    let favCount = 0;

    if (Array.isArray(sectionPdfs)) {
      for (let i = 0; i < sectionPdfs.length; i++) {
        if (state.matFavorites.has(String(sectionPdfs[i].id))) favCount++;
      }
    }

    for (let i = 0; i < sectionSims.length; i++) {
      const sim = sectionSims[i];
      if (state.favorites.has(String(sim.id))) favCount++;
      if (sim.stats.attemptsCount > 0) {
        completed++;
        attempts += sim.stats.attemptsCount;
        bestPctSum += sim.stats.bestPct;
      }
    }

    els.kpiAttempts.textContent = String(attempts);
    els.kpiFavorites.textContent = `${favCount} ★`;
    if (completed > 0) {
      const avg = Math.round(bestPctSum / completed);
      els.kpiAverage.textContent = formatPctScore(avg);
    } else {
      els.kpiAverage.textContent = '—';
    }
    const kpiGrid = els.studentWorkspace && els.studentWorkspace.querySelector('.kpi-grid');
    if (kpiGrid) {
      kpiGrid.classList.toggle('hidden', getPrefs().showKpis === false);
    }
  }

  function applyFilters(sectionSims) {
    const query = state.filters.search.trim().toLowerCase();
    return sectionSims.filter(function (sim) {
      if (state.filters.onlyFavorites && !state.favorites.has(String(sim.id))) return false;
      if (state.activeSection === 'testes' && state.filters.tipo !== 'all' && sim.tipo !== state.filters.tipo) {
        return false;
      }
      if (query) {
        const hay = [sim.titulo, cleanTitle(sim.titulo), sim.unidades, sim.autor, sim.teste]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(query)) return false;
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
    if (state.filters.orderDir === 'asc') {
      list.reverse();
    }
    return list;
  }

  function getTestSortWeight(testeName) {
    const lower = String(testeName || '').toLowerCase();
    if (lower.includes('exame') || lower.includes('recurso')) return 10000;
    const m = lower.match(/teste\s*(\d+)/);
    return m ? parseInt(m[1], 10) : 0;
  }

  function groupByTeste(sims) {
    const map = new Map();
    for (let i = 0; i < sims.length; i++) {
      const sim = sims[i];
      const key = sim.teste || 'Geral';
      if (!map.has(key)) map.set(key, { key, sims: [] });
      map.get(key).sims.push(sim);
    }
    const groups = Array.from(map.values());
    const dir = state.filters.orderDir === 'asc' ? -1 : 1;
    groups.sort(function (a, b) {
      const wa = getTestSortWeight(a.key);
      const wb = getTestSortWeight(b.key);
      if (wa !== wb) return (wb - wa) * dir;
      return a.key.localeCompare(b.key, 'pt', { numeric: true }) * dir;
    });
    return groups;
  }

  function buildListRowHtml(sim) {
    const st = sim.stats;
    const isFav = state.favorites.has(String(sim.id));
    const isExam = isExamSim(sim);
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
            <strong>${formatPctScore(st.bestPct)}</strong>
            <span>${st.attemptsCount} ${st.attemptsCount === 1 ? 'tentativa' : 'tentativas'}</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill ${getPerformanceClass(st.bestPct)}" style="width:${st.bestPct}%;"></div>
          </div>
        </div>
      `
      : `<div class="sim-row-progress"><span class="sim-unstarted">Por iniciar</span></div>`;

    return `
      <article class="sim-row ${isExam ? 'is-exam' : ''}" draggable="true" data-item-id="${escapeHtml(sim.id)}" data-ref-type="${isExam ? 'exame' : 'testes'}" data-ref-course="${escapeHtml(sim.courseId)}" data-ref-sigla="${escapeHtml(sim.courseSigla)}" data-ref-section="${isExam ? 'exame' : 'testes'}" data-ref-title="${escapeHtml(displayTitle)}" title="Podes arrastar este simulador para o Chat">
        <button type="button" class="star-btn ${isFav ? 'is-fav' : ''}" data-fav-id="${escapeHtml(sim.id)}" aria-label="${isFav ? 'Remover dos fixados' : 'Fixar simulador'}" title="${isFav ? 'Remover dos fixados' : 'Fixar simulador'}">${isFav ? '★' : '☆'}</button>

        <div class="sim-row-main">
          <div class="sim-row-header">
            ${sim.tipo ? `<span class="badge ${tipoClass}">${escapeHtml(sim.tipo)}</span>` : ''}
            <h3 class="sim-row-title">${escapeHtml(displayTitle)}</h3>
          </div>
          <div class="sim-meta">
            <span>${escapeHtml(numPerguntasText)}</span>
            ${sim.unidades ? `<span>${escapeHtml(sim.unidades)}</span>` : ''}
            ${sim.autor ? `<span>por ${escapeHtml(sim.autor)}</span>` : ''}
          </div>
        </div>

        ${progressHtml}

        <div class="sim-row-actions">
          <a class="btn btn-primary btn-sm sim-open-link" data-sim-id="${escapeHtml(sim.id)}" href="${escapeHtml(safeHref)}"${getPrefs().openSimNewTab ? ' target="_blank" rel="noopener noreferrer"' : ''}>Abrir</a>
          <button type="button" class="icon-btn row-chat-btn" data-sim-chat-id="${escapeHtml(sim.id)}" title="Enviar no Chat" aria-label="Enviar no Chat"><svg class="icon" aria-hidden="true"><use href="#i-chat"></use></svg></button>
          <button type="button" class="icon-btn row-link-btn" data-sim-copy-link="${escapeHtml(sim.id)}" title="Copiar link direto" aria-label="Copiar link direto"><svg class="icon" aria-hidden="true"><use href="#i-link"></use></svg></button>
          ${(Boolean(state.profile && state.profile.role === 'admin') || Boolean(sim.authorId && state.user && sim.authorId === state.user.id)) ? `
            <button type="button" class="btn btn-outline btn-xs btn-row-action" data-sim-edit-id="${escapeHtml(sim.id)}" title="Editar título, autor ou metadados" aria-label="Editar"><svg class="icon" aria-hidden="true"><use href="#i-edit"></use></svg><span class="action-label">Editar</span></button>
            <button type="button" class="btn btn-danger-outline btn-xs btn-row-action" data-sim-delete-id="${escapeHtml(sim.id)}" data-sim-delete-course="${escapeHtml(sim.courseId)}" title="Apagar simulador" aria-label="Apagar"><svg class="icon" aria-hidden="true"><use href="#i-trash"></use></svg><span class="action-label">Apagar</span></button>
          ` : ''}
        </div>
      </article>
    `;
  }

  function hasActiveFilters() {
    return (
      state.filters.onlyFavorites ||
      state.filters.search.trim() !== '' ||
      (state.activeSection === 'testes' && state.filters.tipo !== 'all')
    );
  }

  function clearInlinePdfQueue() {
    if (!els.inlinePdfQueue) return;
    if (els.inlinePdfQueue._pdfQueueApi && typeof els.inlinePdfQueue._pdfQueueApi.clear === 'function') {
      els.inlinePdfQueue._pdfQueueApi.clear();
    } else {
      els.inlinePdfQueue.innerHTML = '';
      els.inlinePdfQueue.classList.add('hidden');
    }
  }

  function syncInlinePublisherDropzone() {
    if (!els.inlineSimPublisher) return;
    const course = state.courses.find(function (c) { return c.id === state.activeCourseId; });
    const secLabel = SECTION_LABELS[state.activeSection] || 'Testes de Treino';
    const fileInp = els.inlineSimPublisher.querySelector('input[type="file"]');
    if (fileInp) {
      if (fileInp.getAttribute('accept') !== '.html,.htm,.pdf,.docx,.doc,.odt,.rtf') {
        fileInp.setAttribute('accept', '.html,.htm,.pdf,.docx,.doc,.odt,.rtf');
      }
      if (!fileInp.multiple) fileInp.multiple = true;
    }
    const dzTitle = els.inlineSimPublisher.querySelector('.dropzone-title');
    if (dzTitle && course && /\.html/i.test(dzTitle.textContent || '') && !/\.pdf/i.test(dzTitle.textContent || '')) {
      dzTitle.textContent = `Arrasta simuladores (.html) ou fichas/exames (.pdf, .docx) para publicar em ${course.sigla} · ${secLabel}`;
    }
  }

  function applyPdfFilters(sectionPdfs) {
    const query = state.filters.search.trim().toLowerCase();
    return (sectionPdfs || []).filter(function (mat) {
      if (state.filters.onlyFavorites && !state.matFavorites.has(String(mat.id))) return false;
      if (state.activeSection === 'testes' && state.filters.tipo !== 'all' && state.filters.tipo !== 'PDF') {
        return false;
      }
      if (query) {
        const hay = [mat.titulo, mat.filename, mat.grupo, mat.author_name, mat.file_ext, 'pdf', 'word']
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }

  function buildPdfTestRowHtml(it, course, section, votesByMat, myVotes, topVotedId, maxVotes) {
    const openUrl = `material.html?id=${encodeURIComponent(it.id)}`;
    const isAdmin = Boolean(state.profile && state.profile.role === 'admin');
    const isOwner = Boolean(state.user && it.uploaded_by && it.uploaded_by === state.user.id);
    const canManage = isAdmin || isOwner;
    const isFav = state.matFavorites.has(String(it.id));
    const isSeen = state.matSeen.has(String(it.id));
    const voteCount = votesByMat.get(it.id) || 0;
    const isVoted = myVotes.has(it.id);
    const fmtSize = window.PortalMaterials && window.PortalMaterials.formatBytes
      ? window.PortalMaterials.formatBytes(it.size_bytes)
      : '';
    const fmtDate = U.formatDatePt ? U.formatDatePt(it.created_at) : '';
    const openTarget = (window.PortalPWA && window.PortalPWA.isStandalone()) ? '' : ' target="_blank" rel="noopener"';

    return `
      <article class="mat-row ${isSeen ? 'is-seen' : ''}" draggable="true" data-item-id="${escapeHtml(it.id)}" data-ref-type="${escapeHtml(section)}" data-ref-kind="mat" data-ref-course="${escapeHtml(course.id)}" data-ref-sigla="${escapeHtml(course.sigla)}" data-ref-section="${escapeHtml(section)}" data-ref-title="${escapeHtml(it.titulo)}" title="Podes arrastar este PDF para o Chat">
        <div class="mat-row-lead">
          <button type="button" class="star-btn ${isFav ? 'is-fav' : ''}" data-sim-mat-fav="${escapeHtml(it.id)}" aria-label="${isFav ? 'Remover dos fixados' : 'Fixar ficha'}" title="${isFav ? 'Remover dos fixados' : 'Fixar ficha'}">${isFav ? '★' : '☆'}</button>
          <div class="mat-row-main">
            <div class="sim-row-header">
              ${(function () { const b = window.PortalMaterials && window.PortalMaterials.getExtBadgeInfo ? window.PortalMaterials.getExtBadgeInfo(it.file_ext) : { label: String(it.file_ext || "PDF").toUpperCase(), cls: "badge-ext-pdf" }; return `<span class="badge ${b.cls}">${escapeHtml(b.label)}</span>`; })()}
              <h3 class="sim-row-title">${escapeHtml(it.titulo)}</h3>
            </div>
            <div class="sim-meta">
              ${fmtSize ? `<span>${escapeHtml(fmtSize)}</span>` : ''}
              ${fmtDate ? `<span>${escapeHtml(fmtDate)}</span>` : ''}
              ${it.author_name ? `<span>por ${escapeHtml(it.author_name)}</span>` : ''}
              ${topVotedId && it.id === topVotedId && maxVotes > 0 ? '<span class="mat-top-badge">🏆 Mais útil</span>' : ''}
              ${isSeen ? '<span class="mat-seen-tag">✓ Visto</span>' : ''}
            </div>
          </div>
        </div>
        <div class="mat-row-actions">
          <a class="btn btn-primary btn-sm" data-sim-mat-open="${escapeHtml(it.id)}" href="${escapeHtml(openUrl)}"${openTarget}>Abrir</a>
          <button type="button" class="mat-seen-btn ${isSeen ? 'is-seen' : ''}" data-sim-mat-seen="${escapeHtml(it.id)}" aria-pressed="${isSeen ? 'true' : 'false'}" title="${isSeen ? 'Marcar como por ver' : 'Marcar como visto'}" aria-label="Marcar como visto">✓</button>
          <button type="button" class="mat-vote-btn ${isVoted ? 'is-voted' : ''}" data-sim-mat-vote="${escapeHtml(it.id)}" aria-pressed="${isVoted ? 'true' : 'false'}" title="${isVoted ? 'Remover voto Útil' : 'Marcar como Útil'}">👍 <span>${voteCount}</span></button>
          <button type="button" class="icon-btn row-chat-btn" data-sim-mat-chat="${escapeHtml(it.id)}" title="Enviar no Chat" aria-label="Enviar no Chat"><svg class="icon" aria-hidden="true"><use href="#i-chat"></use></svg></button>
          <button type="button" class="icon-btn row-link-btn" data-sim-mat-copy="${escapeHtml(it.id)}" title="Copiar link direto" aria-label="Copiar link direto"><svg class="icon" aria-hidden="true"><use href="#i-link"></use></svg></button>
          <button type="button" class="icon-btn" data-sim-mat-download="${escapeHtml(it.id)}" title="Descarregar ${escapeHtml(it.filename)}" aria-label="Descarregar"><svg class="icon" aria-hidden="true"><use href="#i-download"></use></svg></button>
          ${canManage ? `
            <button type="button" class="btn btn-outline btn-xs btn-row-action" data-sim-mat-edit="${escapeHtml(it.id)}" title="Editar título ou grupo" aria-label="Editar"><svg class="icon" aria-hidden="true"><use href="#i-edit"></use></svg><span class="action-label">Editar</span></button>
            <button type="button" class="btn btn-danger-outline btn-xs btn-row-action" data-sim-mat-delete="${escapeHtml(it.id)}" title="Apagar PDF" aria-label="Apagar"><svg class="icon" aria-hidden="true"><use href="#i-trash"></use></svg><span class="action-label">Apagar</span></button>
          ` : ''}
        </div>
      </article>
    `;
  }

  function renderSimulatorsList(filteredSims, totalSimsInSec, filteredPdfs, totalPdfsInSec) {
    const pdfsList = Array.isArray(filteredPdfs) ? filteredPdfs : [];
    const totalInSection = (totalSimsInSec || 0) + (totalPdfsInSec || 0);

    if (filteredSims.length === 0 && pdfsList.length === 0) {
      els.simulatorsContainer.innerHTML = '';
      els.emptyState.classList.remove('hidden');

      if (totalInSection === 0) {
        els.emptyTitle.textContent =
          state.activeSection === 'exame'
            ? 'Sem exames finais nesta cadeira'
            : 'Sem testes de treino nesta cadeira';
        els.emptyMessage.textContent =
          'Arrasta simuladores (.html) ou fichas/exames (.pdf) para a zona acima para partilhares com a turma.';
        els.resetFiltersBtn.classList.add('hidden');
      } else if (state.filters.onlyFavorites) {
        els.emptyTitle.textContent = 'Sem itens fixados';
        els.emptyMessage.textContent = 'Clica na estrela (☆) junto a qualquer simulador ou ficha PDF para o fixar aqui.';
        els.resetFiltersBtn.classList.remove('hidden');
      } else {
        els.emptyTitle.textContent = 'Nenhum item encontrado';
        els.emptyMessage.textContent = 'Nenhum simulador ou ficha PDF corresponde aos filtros aplicados.';
        els.resetFiltersBtn.classList.toggle('hidden', !hasActiveFilters());
      }
      return;
    }

    els.emptyState.classList.add('hidden');
    const ctxKey = `${state.activeCourseId || ''}:${state.activeSection || ''}`;
    let preservedOpen = null;
    if (state.accordionContextKey === ctxKey) {
      const existingDetails = els.simulatorsContainer.querySelectorAll('details.test-accordion[data-group-key]');
      if (existingDetails.length > 0) {
        preservedOpen = new Set();
        existingDetails.forEach(function (d) {
          if (d.open) preservedOpen.add(d.getAttribute('data-group-key'));
        });
      }
    } else {
      state.accordionContextKey = ctxKey;
    }

    // Unificar grupos de simuladores (.teste) e PDFs (.grupo)
    const groupMap = new Map();
    for (let i = 0; i < filteredSims.length; i++) {
      const key = filteredSims[i].teste || 'Geral';
      if (!groupMap.has(key)) groupMap.set(key, { key, sims: [], pdfs: [] });
      groupMap.get(key).sims.push(filteredSims[i]);
    }
    for (let i = 0; i < pdfsList.length; i++) {
      const key = pdfsList[i].grupo || 'Geral';
      if (!groupMap.has(key)) groupMap.set(key, { key, sims: [], pdfs: [] });
      groupMap.get(key).pdfs.push(pdfsList[i]);
    }

    const dir = state.filters.orderDir === 'asc' ? -1 : 1;
    const groups = Array.from(groupMap.values()).sort(function (a, b) {
      const wa = getTestSortWeight(a.key);
      const wb = getTestSortWeight(b.key);
      if (wa !== wb) return (wb - wa) * dir;
      return a.key.localeCompare(b.key, 'pt', { numeric: true }) * dir;
    });

    // Preparar votos dos PDFs da secção
    const votesByMat = new Map();
    const myVotes = new Set();
    const uid = state.user ? state.user.id : null;
    for (let i = 0; i < state.materialVotes.length; i++) {
      const v = state.materialVotes[i];
      votesByMat.set(v.material_id, (votesByMat.get(v.material_id) || 0) + 1);
      if (uid && v.user_id === uid) myVotes.add(v.material_id);
    }
    let topVotedId = null;
    let maxVotes = 0;
    for (let i = 0; i < pdfsList.length; i++) {
      const vc = votesByMat.get(pdfsList[i].id) || 0;
      if (vc > maxVotes) {
        maxVotes = vc;
        topVotedId = pdfsList[i].id;
      }
    }

    const course = state.courses.find(function (c) { return c.id === state.activeCourseId; }) || { id: state.activeCourseId, sigla: String(state.activeCourseId || '').toUpperCase() };
    const expandAll = hasActiveFilters();
    let html = '';

    for (let g = 0; g < groups.length; g++) {
      const group = groups[g];
      const sortedSims = sortSimsWithinGroup(group.sims);
      const sortedPdfs = group.pdfs.slice().sort(function (x, y) {
        return String(x.titulo || '').localeCompare(String(y.titulo || ''), 'pt', { numeric: true, sensitivity: 'base' }) * (state.filters.orderDir === 'asc' ? 1 : -1);
      });

      const unitsSet = new Set();
      for (let i = 0; i < sortedSims.length; i++) {
        if (sortedSims[i].unidades) unitsSet.add(sortedSims[i].unidades);
      }
      const unitsText = unitsSet.size > 0 ? Array.from(unitsSet).join(' · ') : '';
      const accMode = getPrefs().accordionMode || 'first';
      const isOpen = expandAll
        ? true
        : (preservedOpen !== null
          ? preservedOpen.has(group.key)
          : (accMode === 'all' || (accMode === 'first' && g === 0)));

      let rowsHtml = '<div class="simulators-list">';
      for (let i = 0; i < sortedSims.length; i++) {
        rowsHtml += buildListRowHtml(sortedSims[i]);
      }
      for (let i = 0; i < sortedPdfs.length; i++) {
        rowsHtml += buildPdfTestRowHtml(sortedPdfs[i], course, state.activeSection, votesByMat, myVotes, topVotedId, maxVotes);
      }
      rowsHtml += '</div>';

      let countLabel = '';
      if (sortedSims.length > 0 && sortedPdfs.length > 0) {
        countLabel = `${sortedSims.length} sim. · ${sortedPdfs.length} PDF`;
      } else if (sortedPdfs.length > 0) {
        countLabel = `${sortedPdfs.length} ${sortedPdfs.length === 1 ? 'ficha PDF' : 'fichas PDF'}`;
      } else {
        countLabel = `${sortedSims.length} ${sortedSims.length === 1 ? 'simulador' : 'simuladores'}`;
      }

      html += `
        <details class="test-accordion" data-group-key="${escapeHtml(group.key)}" ${isOpen ? 'open' : ''}>
          <summary class="test-accordion-summary">
            <div class="test-summary-left">
              <span class="test-chevron" aria-hidden="true">▶</span>
              <h3 class="test-summary-title">${escapeHtml(group.key)}</h3>
              ${unitsText ? `<span class="test-summary-units">${escapeHtml(unitsText)}</span>` : ''}
            </div>
            <div class="test-summary-right">
              <span class="test-summary-count">${countLabel}</span>
            </div>
          </summary>
          <div class="test-accordion-body">${rowsHtml}</div>
        </details>
      `;
    }

    els.simulatorsContainer.innerHTML = html;
  }

  function renderCourseView() {
    const course = state.courses.find(function (c) { return c.id === state.activeCourseId; });
    if (!course) {
      openHub();
      return;
    }

    const enriched = getEnrichedSimulators();
    const courseSims = enriched.filter(function (s) { return s.courseId === course.id; });
    const testesSims = courseSims.filter(function (s) { return !isExamSim(s); });
    const exameSims = courseSims.filter(function (s) { return isExamSim(s); });
    const courseMats = state.materials.filter(function (m) { return m.course_id === course.id; });
    const ppMats = courseMats.filter(function (m) { return m.section === 'powerpoint'; });
    const resMats = courseMats.filter(function (m) { return m.section === 'resumos'; });
    const testesPdfs = courseMats.filter(function (m) { return m.section === 'testes'; });
    const examePdfs = courseMats.filter(function (m) { return m.section === 'exame'; });

    renderCourseSidebar(course, testesSims.length + testesPdfs.length, exameSims.length + examePdfs.length, ppMats.length, resMats.length);
    renderCoursePresencePill();
    pushCurrentPresence();

    els.viewTitle.textContent = SECTION_LABELS[state.activeSection] || 'Simuladores';
    els.viewSubtitle.textContent = `${course.sigla} · ${course.nome}`;
    if (els.courseHelpCallout) {
      const cNotice = getActiveCourseNotice(course.id);
      if (cNotice) {
        els.courseHelpCallout.innerHTML = `<strong>⚠ ${escapeHtml(cNotice)}</strong><span>Ajuda a turma a completar ${escapeHtml(course.sigla)} partilhando PowerPoints, resumos, testes ou exames.</span>`;
        els.courseHelpCallout.classList.remove('hidden');
      } else {
        els.courseHelpCallout.classList.add('hidden');
      }
    }

    const isMaterials = state.activeSection === 'powerpoint' || state.activeSection === 'resumos';
    els.studentWorkspace.classList.toggle('hidden', isMaterials);
    if (els.materialsWorkspace) {
      els.materialsWorkspace.classList.toggle('hidden', !isMaterials);
    }

    if (isMaterials) {
      if (window.PortalMaterials && els.materialsWorkspace) {
        const secItems = state.activeSection === 'powerpoint' ? ppMats : resMats;
        window.PortalMaterials.renderMaterialsSection(els.materialsWorkspace, {
          course,
          section: state.activeSection,
          items: secItems,
          isAdmin: Boolean(state.profile && state.profile.role === 'admin'),
          userId: state.user ? state.user.id : null,
          authorName: state.profile ? state.profile.display_name : '',
          matFavorites: state.matFavorites,
          matSeen: state.matSeen,
          materialVotes: state.materialVotes,
          onToggleFav: function (id, on) {
            if (on) state.matFavorites.add(String(id));
            else state.matFavorites.delete(String(id));
            persistMaterialUserState();
          },
          onToggleSeen: function (id, on) {
            if (on) state.matSeen.add(String(id));
            else state.matSeen.delete(String(id));
            persistMaterialUserState();
          },
          onVoteChange: function (matId, nowVoted) {
            const uid = state.user ? state.user.id : null;
            if (!uid) return;
            state.materialVotes = state.materialVotes.filter(function (v) {
              return !(v.material_id === matId && v.user_id === uid);
            });
            if (nowVoted) state.materialVotes.push({ material_id: matId, user_id: uid });
          },
          showToast,
          onEditRequest: function (item) { openEditMaterialModal(item); },
          onChange: function (evt) {
            if (evt.type === 'added' && Array.isArray(evt.rows)) {
              state.materials = state.materials.concat(evt.rows);
              if (window.PortalCommunity && evt.rows.length > 0) {
                const count = evt.rows.length;
                const first = evt.rows[0];
                const author = (state.profile && state.profile.display_name) || first.author_name || 'Colega';
                const grupo = first.grupo && first.grupo !== 'Geral' ? first.grupo : '';
                const isPP = state.activeSection === 'powerpoint';
                let summaryText = '';
                if (count === 1) {
                  summaryText = isPP
                    ? `${author} adicionou o PowerPoint "${first.titulo}"${grupo ? ` em "${grupo}"` : ''} na cadeira "${course.sigla}"`
                    : `${author} adicionou o resumo "${first.titulo}"${grupo ? ` em "${grupo}"` : ''} na cadeira "${course.sigla}"`;
                } else {
                  summaryText = isPP
                    ? `${author} adicionou ${count} PowerPoints${grupo ? ` em "${grupo}"` : ''} na cadeira "${course.sigla}"`
                    : `${author} adicionou ${count} resumos${grupo ? ` em "${grupo}"` : ''} na cadeira "${course.sigla}"`;
                }
                window.PortalCommunity.logActivity({
                  userId: state.user ? state.user.id : null,
                  authorName: author,
                  actionType: isPP ? 'powerpoint' : 'resumos',
                  courseId: course.id,
                  courseSigla: course.sigla,
                  section: state.activeSection,
                  contextLabel: grupo || null,
                  summary: summaryText,
                  itemCount: count,
                });
              }
            } else if (evt.type === 'updated' && evt.row) {
              state.materials = state.materials.map(function (m) { return m.id === evt.row.id ? evt.row : m; });
            } else if (evt.type === 'deleted' && evt.id) {
              state.materials = state.materials.filter(function (m) { return m.id !== evt.id; });
            }
            renderCourseView();
          },
        });
      }
      return;
    }

    const sectionSims = state.activeSection === 'exame' ? exameSims : testesSims;
    const sectionPdfs = state.activeSection === 'exame' ? examePdfs : testesPdfs;

    // Mostrar filtro de Tipo apenas em Testes de Treino quando há simuladores HTML (em Exame todos são "Exame")
    els.filterTipo.classList.toggle('hidden', state.activeSection === 'exame' || sectionSims.length === 0);

    renderContinueBannerForCourse(courseSims);
    renderKpis(sectionSims, sectionPdfs);

    if (window.PortalPublisher && els.inlineSimPublisher && state.user) {
      const pubKey = `${course.id}:${state.activeSection}`;
      if (state.inlinePublisherKey !== pubKey) {
        state.inlinePublisherKey = pubKey;
        window.PortalPublisher.mountPublisher(els.inlineSimPublisher, {
          mode: 'inline',
          courses: state.courses,
          simulators: state.simulators,
          isAdmin: Boolean(state.profile && state.profile.role === 'admin'),
          userId: state.user.id,
          defaultAuthor: (state.profile && state.profile.display_name) || 'Estudante',
          lockedUc: course.id,
          lockedSection: state.activeSection,
          showToast,
          onPublished: function (res) {
            if (res && res.simulator) {
              const enrichedNew = Object.assign({}, res.simulator, {
                courseId: course.id,
                courseSigla: course.sigla,
                courseColor: course.cor || '#2563eb',
              });
              const idx = state.simulators.findIndex(function (s) { return s.caminho === enrichedNew.caminho; });
              const wasNew = idx < 0;
              if (idx >= 0) state.simulators[idx] = enrichedNew;
              else state.simulators.push(enrichedNew);
              if (wasNew && window.PortalCommunity) {
                const author = enrichedNew.autor || (state.profile && state.profile.display_name) || 'Colega';
                const isEx = isExamSim(enrichedNew);
                const tLabel = enrichedNew.teste && enrichedNew.teste !== 'Geral' ? enrichedNew.teste : '';
                const summaryText = isEx
                  ? `${author} adicionou o exame "${cleanTitle(enrichedNew.titulo)}" na cadeira "${course.sigla}"`
                  : `${author} adicionou o teste "${cleanTitle(enrichedNew.titulo)}"${tLabel ? ` em "${tLabel}"` : ''} na cadeira "${course.sigla}"`;
                window.PortalCommunity.logActivity({
                  userId: state.user ? state.user.id : null,
                  authorName: author,
                  actionType: isEx ? 'exame' : 'testes',
                  courseId: course.id,
                  courseSigla: course.sigla,
                  section: isEx ? 'exame' : 'testes',
                  contextLabel: tLabel || null,
                  summary: summaryText,
                  itemCount: 1,
                });
              }
              renderCourseView();
            }
          },
        });
      }
    }

    syncInlinePublisherDropzone();

    const filtered = applyFilters(sectionSims);
    const filteredPdfs = applyPdfFilters(sectionPdfs);
    renderSimulatorsList(filtered, sectionSims.length, filteredPdfs, sectionPdfs.length);
  }

  /* ==================== ECRÃ 4 · PAINEL DE MODERAÇÃO ==================== */

  function openAdmin(fromScreen) {
    if (!state.profile || state.profile.role !== 'admin') return;
    state.adminReturnScreen = fromScreen || (state.activeCourseId ? 'course' : 'hub');
    sessionSet(SESSION_SCREEN_KEY, 'admin');
    sessionSet(SESSION_ADMIN_RETURN_KEY, state.adminReturnScreen);
    sessionSet(SESSION_ADMIN_TAB_KEY, state.admin.tab || 'students');
    closeMobileSidebar();
    if (!state._fromPopstate) {
      try { window.history.pushState({ ltdiaScreen: 'admin' }, '', window.location.pathname); } catch (e) {}
    }
    setScreen('admin');
    if (!state.admin.loaded) {
      loadAdminData();
    } else {
      renderAdminPanel();
    }
  }

  async function loadAdminData() {
    if (!state.profile || state.profile.role !== 'admin') return;
    state.admin.loading = true;
    els.adminContent.innerHTML = '<div class="empty-state"><p>A carregar dados da turma...</p></div>';

    try {
      const [data, ideas, freshMats, recentChatsRes, freshNotices] = await Promise.all([
        window.PortalDB.fetchAdminOverview(),
        window.PortalPodium ? window.PortalPodium.fetchFeatureIdeas().catch(function () { return []; }) : Promise.resolve([]),
        window.PortalMaterials ? window.PortalMaterials.fetchAllMaterials().catch(function () { return state.materials; }) : Promise.resolve(state.materials),
        window.PortalDB.client.from('chat_messages').select('user_id, created_at').order('created_at', { ascending: false }).limit(80).then(function (r) { return r.data || []; }).catch(function () { return []; }),
        fetchCourseNotices(),
      ]);
      state.admin.profiles = data.profiles;
      state.admin.attempts = data.attempts;
      state.admin.recentChats = Array.isArray(recentChatsRes) ? recentChatsRes : [];
      state.featureIdeas = Array.isArray(ideas) ? ideas : [];
      if (Array.isArray(freshMats)) state.materials = freshMats;
      if (freshNotices) state.courseNotices = freshNotices;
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
      if (new Date(attempts[i].completed_at).getTime() >= sevenDaysAgo) {
        activeUsers.add(attempts[i].user_id);
      }
    }
    els.adminKpiActive.textContent = String(activeUsers.size);

    for (let i = 0; i < els.adminTabBtns.length; i++) {
      const btn = els.adminTabBtns[i];
      btn.classList.toggle('active', btn.getAttribute('data-admin-tab') === state.admin.tab);
    }

    const searchPlaceholders = {
      students: 'Filtrar aluno por nome ou @handle...',
      materials: 'Filtrar material por título, cadeira, grupo ou autor...',
      simulators: 'Filtrar simulador por título, cadeira ou teste...',
      activity: 'Filtrar atividade por aluno ou simulador...',
      courses: 'Filtrar cadeira por sigla, nome ou semestre...',
      ideas: 'Filtrar ideia ou colega...',
    };
    els.adminSearchInput.placeholder = searchPlaceholders[state.admin.tab] || 'Filtrar...';
    els.adminSearchInput.classList.toggle('hidden', state.admin.tab === 'publish');

    if (state.admin.tab === 'materials') {
      renderAdminMaterialsTab();
      return;
    }

    if (state.admin.tab === 'courses') {
      renderAdminCoursesTab();
      return;
    }

    if (state.admin.tab === 'ideas') {
      renderAdminIdeasTab();
      return;
    }

    if (state.admin.tab === 'publish') {
      if (!window.PortalPublisher) {
        els.adminContent.innerHTML = '<div class="alert-banner">Módulo publisher.js não carregado.</div>';
        return;
      }
      window.PortalPublisher.mountPublisher(els.adminContent, {
        mode: 'admin',
        courses: state.courses,
        simulators: state.simulators,
        isAdmin: Boolean(state.profile && state.profile.role === 'admin'),
        userId: state.user ? state.user.id : null,
        defaultAuthor: (state.profile && state.profile.display_name) || 'Gabriel',
        showToast,
        onPublished: function (res) {
          if (res && res.newCourse && !state.courses.some(function (c) { return c.id === res.newCourse.id; })) {
            state.courses.push(res.newCourse);
          }
          if (res && res.simulator) {
            const ucId = res.path.split('/')[1];
            const course = state.courses.find(function (c) { return c.id === ucId; });
            const enriched = Object.assign({}, res.simulator, {
              courseId: course ? course.id : ucId,
              courseSigla: course ? course.sigla : ucId.toUpperCase(),
              courseColor: course ? course.cor : '#2563eb',
            });
            const idx = state.simulators.findIndex(function (s) { return s.caminho === enriched.caminho; });
            const wasNew = idx < 0;
            if (idx >= 0) state.simulators[idx] = enriched;
            else state.simulators.push(enriched);
            if (wasNew && window.PortalCommunity) {
              const author = enriched.autor || (state.profile && state.profile.display_name) || 'Colega';
              const isEx = isExamSim(enriched);
              const tLabel = enriched.teste && enriched.teste !== 'Geral' ? enriched.teste : '';
              const summaryText = isEx
                ? `${author} adicionou o exame "${cleanTitle(enriched.titulo)}" na cadeira "${enriched.courseSigla}"`
                : `${author} adicionou o teste "${cleanTitle(enriched.titulo)}"${tLabel ? ` em "${tLabel}"` : ''} na cadeira "${enriched.courseSigla}"`;
              window.PortalCommunity.logActivity({
                userId: state.user ? state.user.id : null,
                authorName: author,
                actionType: isEx ? 'exame' : 'testes',
                courseId: enriched.courseId,
                courseSigla: enriched.courseSigla,
                section: isEx ? 'exame' : 'testes',
                contextLabel: tLabel || null,
                summary: summaryText,
                itemCount: 1,
              });
            }
          }
        },
      });
      return;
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

    if (state.admin.tab === 'students') {
      const nowMs = Date.now();
      const onlineCutoff = nowMs - 30 * 60 * 1000;
      const todayCutoff = nowMs - 24 * 60 * 60 * 1000;
      const norm = function (v) {
        return String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
      };
      const recentChats = state.admin.recentChats || [];

      const rows = profiles
        .filter(function (p) {
          if (!q) return true;
          return `${p.display_name} ${p.username}`.toLowerCase().includes(q);
        })
        .map(function (p) {
          const userAtts = attempts.filter(function (a) { return a.user_id === p.id; });
          const uniqueSims = new Set(userAtts.map(function (a) { return a.simulator_id; })).size;
          const cStats = U.countContributions(p, {
            materials: state.materials,
            simulators: state.simulators,
            ideas: state.featureIdeas,
          });
          const pPpts = cStats.ppts;
          const pRes = cStats.resumos;
          const pSims = cStats.sims;
          const contribPts = cStats.totalPts;

          const timestamps = [];
          if (userAtts.length && userAtts[0].completed_at) timestamps.push(userAtts[0].completed_at);
          pPpts.concat(pRes).forEach(function (m) { if (m.created_at) timestamps.push(m.created_at); });
          recentChats.forEach(function (c) { if (c.user_id === p.id && c.created_at) timestamps.push(c.created_at); });

          let lastAt = null;
          let lastMs = 0;
          for (let i = 0; i < timestamps.length; i++) {
            const ms = new Date(timestamps[i]).getTime() || 0;
            if (ms > lastMs) {
              lastMs = ms;
              lastAt = timestamps[i];
            }
          }

          const isOnline = lastMs >= onlineCutoff;
          const isRecent = !isOnline && lastMs >= todayCutoff;

          return {
            p,
            count: userAtts.length,
            uniqueSims,
            contribPts,
            pPptsCount: pPpts.length,
            pResCount: pRes.length,
            pSimsCount: pSims.length,
            lastAt,
            lastMs,
            isOnline,
            isRecent,
          };
        })
        .sort(function (a, b) {
          if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
          if (b.lastMs !== a.lastMs) return b.lastMs - a.lastMs;
          if (b.contribPts !== a.contribPts) return b.contribPts - a.contribPts;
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
                <th>Estado</th>
                <th>Tentativas</th>
                <th>Contribuições</th>
                <th>Última Atividade</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${rows.map(function (r) {
                const statusHtml = r.isOnline
                  ? '<span class="status-pill is-online" title="Ativo nos últimos 30 minutos"><span class="status-dot"></span>Online</span>'
                  : r.isRecent
                    ? '<span class="status-pill is-recent" title="Ativo nas últimas 24 horas"><span class="status-dot"></span>Hoje</span>'
                    : '<span class="status-pill is-offline"><span class="status-dot"></span>Offline</span>';

                const parts = [];
                if (r.pPptsCount) parts.push(`${r.pPptsCount} PPT`);
                if (r.pResCount) parts.push(`${r.pResCount} Res`);
                if (r.pSimsCount) parts.push(`${r.pSimsCount} T+E`);
                const contribHtml = r.contribPts > 0
                  ? `<div class="admin-contrib-cell"><span class="admin-contrib-pts">${r.contribPts} ${r.contribPts === 1 ? 'pt' : 'pts'}</span>${parts.length ? `<span class="sidebar-user-handle">${escapeHtml(parts.join(' · '))}</span>` : ''}</div>`
                  : '<span class="admin-contrib-pts is-zero">0 pts</span>';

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
                    <td>${statusHtml}</td>
                    <td>
                      <strong>${r.count}</strong>
                      <div class="sidebar-user-handle">${r.uniqueSims} / ${state.simulators.length} testes</div>
                    </td>
                    <td>${contribHtml}</td>
                    <td>${escapeHtml(formatDateTimePt(r.lastAt))}</td>
                    <td>
                      <div class="admin-course-actions">
                        <button type="button" class="btn btn-outline btn-xs">Ver detalhe</button>
                        ${r.p.role !== 'admin' ? `<button type="button" class="btn btn-danger-outline btn-xs" data-delete-profile-id="${escapeHtml(r.p.id)}" title="Eliminar perfil de ${escapeHtml(r.p.display_name)}">Apagar</button>` : ''}
                      </div>
                    </td>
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
                    <td>
                      <div class="admin-course-actions">
                        <button type="button" class="btn btn-outline btn-xs" data-admin-edit-sim="${escapeHtml(r.s.id)}">Editar</button>
                        <button type="button" class="btn btn-danger-outline btn-xs" data-delete-sim="${escapeHtml(r.s.id)}" data-delete-course="${escapeHtml(r.s.courseId)}">Apagar</button>
                      </div>
                    </td>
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

  function slugifyCourseId(raw) {
    return String(raw || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .slice(0, 20);
  }

  function renderAdminMaterialsTab() {
    const q = state.admin.search.trim().toLowerCase();
    const courseById = new Map();
    for (let i = 0; i < state.courses.length; i++) {
      courseById.set(state.courses[i].id, state.courses[i]);
    }

    const totalBytes = state.materials.reduce(function (acc, m) { return acc + (Number(m.size_bytes) || 0); }, 0);
    const quotaBytes = 1024 * 1024 * 1024; // 1 GB plano gratuito Supabase Storage
    const usedPct = Math.min(100, Math.round((totalBytes / quotaBytes) * 1000) / 10);
    const fmtSize = window.PortalMaterials && window.PortalMaterials.formatBytes
      ? window.PortalMaterials.formatBytes
      : function (b) { return `${Math.round((b || 0) / 1024)} KB`; };

    const ppTotal = state.materials.filter(function (m) { return m.section === 'powerpoint'; }).length;
    const resTotal = state.materials.filter(function (m) { return m.section === 'resumos'; }).length;
    const testPdfTotal = state.materials.filter(function (m) { return m.section === 'testes' || m.section === 'exame'; }).length;

    const filtered = state.materials
      .filter(function (m) {
        if (!q) return true;
        const c = courseById.get(m.course_id);
        const hay = `${m.titulo} ${m.filename} ${m.grupo} ${m.section} ${m.file_ext} ${m.author_name || ''} ${c ? c.sigla + ' ' + c.nome : m.course_id}`.toLowerCase();
        return hay.includes(q);
      })
      .slice()
      .sort(function (a, b) {
        return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
      });

    els.adminContent.innerHTML = `
      <div class="admin-courses-stack">
        <section class="admin-storage-card">
          <div class="admin-storage-top">
            <div>
              <strong>Armazenamento Supabase (Bucket "materials")</strong>
              <span class="field-hint">${state.materials.length} ficheiros (${ppTotal} PowerPoints · ${resTotal} Resumos${testPdfTotal ? ` · ${testPdfTotal} Testes/Exames PDF` : ''})</span>
            </div>
            <strong class="admin-storage-size">${escapeHtml(fmtSize(totalBytes))} / 1 GB (${String(usedPct).replace('.', ',')}%)</strong>
          </div>
          <div class="progress-track">
            <div class="progress-fill ${usedPct >= 80 ? 'perf-low' : usedPct >= 50 ? 'perf-medium' : 'perf-good'}" style="width:${Math.max(usedPct, totalBytes > 0 ? 1 : 0)}%;"></div>
          </div>
        </section>

        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Ficheiro</th>
                <th>UC / Secção</th>
                <th>Autor</th>
                <th>Tamanho</th>
                <th>Data</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.length === 0 ? `
                <tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:1.5rem;">Nenhum material encontrado.</td></tr>
              ` : filtered.map(function (m) {
                const c = courseById.get(m.course_id);
                const ucLabel = c ? c.sigla : String(m.course_id || '').toUpperCase();
                const secLabel = SECTION_LABELS[m.section] || m.section;
                const ext = String(m.file_ext || 'doc').toUpperCase();
                const extCls = ext === 'PDF' ? 'badge-ext-pdf' : (ext === 'PPTX' || ext === 'PPT' || ext === 'ODP') ? 'badge-ext-ppt' : (ext === 'DOCX' || ext === 'DOC' || ext === 'ODT' || ext === 'RTF') ? 'badge-ext-doc' : 'badge-ext-html';
                return `
                  <tr>
                    <td>
                      <div class="admin-mat-title-cell">
                        <span class="badge ${extCls}">${escapeHtml(ext)}</span>
                        <div>
                          <strong>${escapeHtml(m.titulo)}</strong>
                          <div class="sidebar-user-handle">${escapeHtml(m.grupo || 'Geral')}</div>
                        </div>
                      </div>
                    </td>
                    <td>${escapeHtml(ucLabel)} · ${escapeHtml(secLabel)}</td>
                    <td>${escapeHtml(m.author_name || '—')}</td>
                    <td>${escapeHtml(fmtSize(m.size_bytes))}</td>
                    <td>${escapeHtml(formatDateTimePt(m.created_at))}</td>
                    <td>
                      <div class="admin-course-actions">
                        <a class="btn btn-outline btn-xs" href="material.html?id=${encodeURIComponent(m.id)}" target="_blank" rel="noopener">Abrir</a>
                        <button type="button" class="btn btn-outline btn-xs" data-admin-mat-edit="${escapeHtml(m.id)}">Editar</button>
                        <button type="button" class="btn btn-danger-outline btn-xs" data-admin-mat-delete="${escapeHtml(m.id)}">Apagar</button>
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderAdminCoursesTab() {
    const q = state.admin.search.trim().toLowerCase();
    const editing = state.admin.editingCourseId
      ? state.courses.find(function (c) { return c.id === state.admin.editingCourseId; }) || null
      : null;

    const filteredCourses = state.courses.filter(function (c) {
      if (!q) return true;
      return `${c.sigla} ${c.nome} ${c.id} ${c.semestre || ''}`.toLowerCase().includes(q);
    });

    const colorPresets = ['#2563eb', '#16a34a', '#7c3aed', '#d97706', '#db2777', '#0891b2', '#dc2626', '#4f46e5'];
    const formIdVal = editing ? editing.id : '';
    const formSiglaVal = editing ? editing.sigla : '';
    const formNomeVal = editing ? editing.nome : '';
    const formSemVal = editing ? (editing.semestre || '1.º Semestre') : '1.º Semestre';
    const formCorVal = editing ? (editing.cor || '#2563eb') : '#2563eb';

    els.adminContent.innerHTML = `
      <div class="admin-courses-stack">
        <section class="publish-panel admin-course-form-card">
          <div class="admin-course-form-head">
            <div>
              <h3 class="modal-title">${editing ? `Editar cadeira: ${escapeHtml(editing.sigla)}` : 'Adicionar nova cadeira'}</h3>
              <p class="modal-sub">${editing
                ? 'Altera sigla, nome, semestre ou cor em data/courses.json (o ID da pasta mantém-se intacto).'
                : 'Cria automaticamente a entrada em data/courses.json e o catálogo data/<id>.json vazio no GitHub.'}</p>
            </div>
            ${editing ? '<button id="course-cancel-edit" type="button" class="btn btn-outline btn-xs">Cancelar edição</button>' : ''}
          </div>

          <form id="admin-course-form" class="publish-grid">
            <div class="form-field">
              <label for="course-sigla">Sigla</label>
              <input id="course-sigla" type="text" class="control-input" value="${escapeHtml(formSiglaVal)}" placeholder="Ex.: BD, IA, ED..." maxlength="16" required ${state.admin.courseSaving ? 'disabled' : ''}>
            </div>

            <div class="form-field">
              <label for="course-id">ID / Pasta (minúsculas)</label>
              <input id="course-id" type="text" class="control-input ${editing ? 'input-readonly' : ''}" value="${escapeHtml(formIdVal)}" placeholder="Ex.: bd, ia, ed" maxlength="20" pattern="[a-z0-9-]{2,20}" required ${editing || state.admin.courseSaving ? 'readonly' : ''}>
              <small class="field-hint">${editing ? 'Fixo para preservar caminhos e histórico.' : 'Gera o ficheiro data/<id>.json.'}</small>
            </div>

            <div class="form-field publish-span-2">
              <label for="course-nome">Nome completo da Unidade Curricular</label>
              <input id="course-nome" type="text" class="control-input" value="${escapeHtml(formNomeVal)}" placeholder="Ex.: Bases de Dados" maxlength="100" required ${state.admin.courseSaving ? 'disabled' : ''}>
            </div>

            <div class="form-field">
              <label for="course-semestre">Semestre</label>
              <input id="course-semestre" type="text" list="course-sem-suggestions" class="control-input" value="${escapeHtml(formSemVal)}" maxlength="30" required ${state.admin.courseSaving ? 'disabled' : ''}>
              <datalist id="course-sem-suggestions">
                <option value="1.º Semestre"></option>
                <option value="2.º Semestre"></option>
                <option value="Anual"></option>
              </datalist>
            </div>

            <div class="form-field">
              <label for="course-cor">Cor de destaque</label>
              <div class="course-color-picker">
                <input id="course-cor" type="color" value="${escapeHtml(formCorVal)}" ${state.admin.courseSaving ? 'disabled' : ''}>
                <div class="course-color-swatches">
                  ${colorPresets.map(function (hex) {
                    return `<button type="button" class="color-swatch ${hex.toLowerCase() === formCorVal.toLowerCase() ? 'active' : ''}" data-course-color="${hex}" style="background-color:${hex};" aria-label="Cor ${hex}"></button>`;
                  }).join('')}
                </div>
              </div>
            </div>

            ${state.admin.courseError ? `<p class="form-error publish-span-2">${escapeHtml(state.admin.courseError)}</p>` : ''}

            <div class="publish-actions publish-span-2">
              <button id="course-submit-btn" type="submit" class="btn btn-primary" ${state.admin.courseSaving ? 'disabled' : ''}>
                ${state.admin.courseSaving
                  ? 'A guardar no GitHub...'
                  : (editing ? 'Guardar alterações' : '+ Criar Cadeira')}
              </button>
            </div>
          </form>
        </section>

        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Cadeira</th>
                <th>ID / Ficheiro</th>
                <th>Semestre</th>
                <th>Simuladores</th>
                <th>Materiais</th>
                <th>Aviso no Hub</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              ${filteredCourses.length === 0 ? `
                <tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:1.5rem;">Nenhuma cadeira encontrada.</td></tr>
              ` : filteredCourses.map(function (c) {
                const simCount = state.simulators.filter(function (s) { return s.courseId === c.id; }).length;
                const matCount = state.materials.filter(function (m) { return m.course_id === c.id; }).length;
                const activeNotice = getActiveCourseNotice(c.id);
                return `
                  <tr>
                    <td>
                      <div class="admin-course-cell">
                        <span class="course-dot" style="background:${escapeHtml(c.cor || '#2563eb')};"></span>
                        <div>
                          <strong>${escapeHtml(c.sigla)}</strong>
                          <div class="sidebar-user-handle">${escapeHtml(c.nome)}</div>
                        </div>
                      </div>
                    </td>
                    <td><code>${escapeHtml(c.id)}</code></td>
                    <td>${escapeHtml(c.semestre || '—')}</td>
                    <td>${simCount}</td>
                    <td>${matCount}</td>
                    <td>
                      <div class="admin-notice-cell">
                        <button type="button" class="btn ${activeNotice ? 'btn-notice-active' : 'btn-outline'} btn-xs" data-toggle-course-notice="${escapeHtml(c.id)}" title="${activeNotice ? 'Clica para desativar o aviso no Hub' : 'Clica para mostrar o aviso amarelo no Hub'}">
                          ${activeNotice ? `⚠ ${escapeHtml(activeNotice)}` : '⚠ Pedir ajuda'}
                        </button>
                        ${activeNotice ? `<button type="button" class="btn btn-ghost btn-xs" data-edit-course-notice="${escapeHtml(c.id)}" title="Personalizar texto do aviso">✎</button>` : ''}
                      </div>
                    </td>
                    <td>
                      <div class="admin-course-actions">
                        <button type="button" class="btn btn-outline btn-xs" data-edit-course="${escapeHtml(c.id)}">Editar</button>
                        <button type="button" class="btn btn-danger-outline btn-xs" data-delete-course-id="${escapeHtml(c.id)}">Apagar</button>
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const form = els.adminContent.querySelector('#admin-course-form');
    const siglaInput = els.adminContent.querySelector('#course-sigla');
    const idInput = els.adminContent.querySelector('#course-id');
    const corInput = els.adminContent.querySelector('#course-cor');
    const cancelBtn = els.adminContent.querySelector('#course-cancel-edit');

    if (cancelBtn) {
      cancelBtn.addEventListener('click', function () {
        state.admin.editingCourseId = null;
        state.admin.courseError = '';
        renderAdminCoursesTab();
      });
    }

    if (!editing && siglaInput && idInput) {
      let idTouched = false;
      idInput.addEventListener('input', function () { idTouched = true; });
      siglaInput.addEventListener('input', function () {
        if (!idTouched) {
          idInput.value = slugifyCourseId(siglaInput.value);
        }
      });
    }

    els.adminContent.querySelectorAll('[data-course-color]').forEach(function (sw) {
      sw.addEventListener('click', function () {
        const hex = sw.getAttribute('data-course-color');
        if (corInput) corInput.value = hex;
        els.adminContent.querySelectorAll('[data-course-color]').forEach(function (b) {
          b.classList.toggle('active', b === sw);
        });
      });
    });

    if (form) {
      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        const payload = {
          id: String(idInput.value || '').trim().toLowerCase(),
          sigla: String(siglaInput.value || '').trim(),
          nome: String(els.adminContent.querySelector('#course-nome').value || '').trim(),
          semestre: String(els.adminContent.querySelector('#course-semestre').value || '1.º Semestre').trim(),
          cor: String(corInput.value || '#2563eb').trim(),
        };

        state.admin.courseSaving = true;
        state.admin.courseError = '';
        renderAdminCoursesTab();

        try {
          const res = editing
            ? await window.PortalDB.updateCourse(payload)
            : await window.PortalDB.createCourse(payload);

          if (res && Array.isArray(res.courses)) {
            state.courses = res.courses;
          } else if (res && res.course) {
            if (editing) {
              state.courses = state.courses.map(function (c) { return c.id === res.course.id ? res.course : c; });
            } else {
              state.courses.push(res.course);
            }
          }

          // Atualizar sigla/cor nos simuladores em memória da cadeira editada
          if (editing && res && res.course) {
            state.simulators = state.simulators.map(function (s) {
              return s.courseId === res.course.id
                ? Object.assign({}, s, { courseSigla: res.course.sigla, courseColor: res.course.cor })
                : s;
            });
          }

          state.admin.courseSaving = false;
          state.admin.editingCourseId = null;
          showToast(editing
            ? `Cadeira "${payload.sigla}" atualizada ✓ (Pages atualiza em ~45s)`
            : `Cadeira "${payload.sigla}" criada ✓ (Pages atualiza em ~45s)`);
          renderAdminCoursesTab();
        } catch (err) {
          state.admin.courseSaving = false;
          state.admin.courseError = err.message || 'Erro ao guardar cadeira.';
          renderAdminCoursesTab();
        }
      });
    }
  }

  function renderAdminIdeasTab() {
    const q = state.admin.search.trim().toLowerCase();
    const profiles = state.admin.profiles || [];
    const ideas = (state.featureIdeas || []).filter(function (it) {
      if (!q) return true;
      return `${it.author_name} ${it.titulo} ${it.descricao || ''}`.toLowerCase().includes(q);
    });

    els.adminContent.innerHTML = `
      <div class="admin-courses-stack">
        <section class="publish-panel admin-course-form-card">
          <div class="admin-course-form-head">
            <div>
              <h3 class="modal-title">💡 Atribuir pontos por ideia de funcionalidade</h3>
              <p class="modal-sub">Recompensa colegas que sugiram funcionalidades aprovadas para o LTDIA Hub (padrão: +3 pontos no Pódio).</p>
            </div>
          </div>

          <form id="admin-idea-form" class="publish-grid">
            <div class="form-field">
              <label for="idea-user-id">Colega / Perfil</label>
              <select id="idea-user-id" class="control-select" required ${state.admin.ideaSaving ? 'disabled' : ''}>
                ${profiles.map(function (p) {
                  const selAttr = state.admin.ideaPreselectUserId === p.id ? ' selected' : '';
                  return `<option value="${escapeHtml(p.id)}" data-name="${escapeHtml(p.display_name)}"${selAttr}>${escapeHtml(p.display_name)} (@${escapeHtml(p.username)})</option>`;
                }).join('')}
              </select>
            </div>

            <div class="form-field">
              <label for="idea-points">Pontos a atribuir</label>
              <input id="idea-points" type="number" min="1" max="20" class="control-input" value="3" required ${state.admin.ideaSaving ? 'disabled' : ''}>
            </div>

            <div class="form-field publish-span-2">
              <label for="idea-titulo">Título curto da ideia</label>
              <input id="idea-titulo" type="text" class="control-input" placeholder="Ex.: Gráficos estilo Bom Condutor, Anexos no Chat..." maxlength="100" required ${state.admin.ideaSaving ? 'disabled' : ''}>
            </div>

            <div class="form-field publish-span-2">
              <label for="idea-desc">Descrição da ideia (opcional)</label>
              <input id="idea-desc" type="text" class="control-input" placeholder="Ex.: Deu a ideia de fazer os gráficos como os do Bom Condutor em F.A.D" maxlength="280" ${state.admin.ideaSaving ? 'disabled' : ''}>
            </div>

            ${state.admin.ideaError ? `<p class="form-error publish-span-2">${escapeHtml(state.admin.ideaError)}</p>` : ''}

            <div class="publish-actions publish-span-2">
              <button type="submit" class="btn btn-primary" ${state.admin.ideaSaving ? 'disabled' : ''}>
                ${state.admin.ideaSaving ? 'A registar...' : '+ Atribuir Pontos no Pódio'}
              </button>
            </div>
          </form>
        </section>

        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Data</th>
                <th>Colega</th>
                <th>Ideia</th>
                <th>Pontos</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              ${ideas.length === 0 ? `
                <tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:1.5rem;">Ainda não foram atribuídos pontos por ideias.</td></tr>
              ` : ideas.map(function (it) {
                return `
                  <tr>
                    <td>${escapeHtml(formatDateTimePt(it.created_at))}</td>
                    <td><strong>${escapeHtml(it.author_name)}</strong></td>
                    <td>
                      <strong>${escapeHtml(it.titulo)}</strong>
                      ${it.descricao ? `<div class="sidebar-user-handle">${escapeHtml(it.descricao)}</div>` : ''}
                    </td>
                    <td><span class="badge badge-tipo-exame">+${it.points} pts</span></td>
                    <td>
                      <button type="button" class="btn btn-danger-outline btn-xs" data-delete-idea-id="${escapeHtml(it.id)}">Remover</button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const form = els.adminContent.querySelector('#admin-idea-form');
    if (form) {
      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        const sel = els.adminContent.querySelector('#idea-user-id');
        const opt = sel && sel.options[sel.selectedIndex];
        const userId = sel ? sel.value : null;
        const authorName = (opt && opt.getAttribute('data-name')) || 'Estudante';
        const titulo = els.adminContent.querySelector('#idea-titulo').value;
        const descricao = els.adminContent.querySelector('#idea-desc').value;
        const points = parseInt(els.adminContent.querySelector('#idea-points').value || '3', 10) || 3;

        state.admin.ideaSaving = true;
        state.admin.ideaError = '';
        renderAdminIdeasTab();

        try {
          const created = await window.PortalPodium.awardFeatureIdea({
            userId,
            authorName,
            titulo,
            descricao,
            points,
          });
          state.featureIdeas = [created].concat(state.featureIdeas || []);
          state.admin.ideaSaving = false;
          if (window.PortalCommunity) {
            window.PortalCommunity.logActivity({
              userId: created.user_id || (state.user ? state.user.id : null),
              authorName: created.author_name,
              actionType: 'ideia',
              summary: `${created.author_name} ganhou +${created.points} pts no Pódio pela ideia "${created.titulo}"`,
              itemCount: 1,
            });
          }
          showToast(`+${created.points} pts atribuídos a ${created.author_name} ✓`);
          renderAdminIdeasTab();
        } catch (err) {
          state.admin.ideaSaving = false;
          state.admin.ideaError = err.message || 'Erro ao atribuir pontos (confirma se executaste fase4b_podio_ideias.sql).';
          renderAdminIdeasTab();
        }
      });
    }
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
    const createdTxt = p.created_at ? `Conta criada em ${formatDateOnlyPt(p.created_at)}` : '';
    els.studentDetailSub.textContent = [`@${p.username}`, createdTxt, `${userAtts.length} ${userAtts.length === 1 ? 'tentativa registada' : 'tentativas registadas'}`].filter(Boolean).join(' · ');

    const cStats = U.countContributions(p, {
      materials: state.materials,
      simulators: state.simulators,
      ideas: state.featureIdeas,
    });
    const pPpts = cStats.pptsCount;
    const pRes = cStats.resumosCount;
    const pSims = cStats.simsCount;
    const pIdeas = cStats.ideas;
    const pIdeaPts = cStats.ideaPts;
    const pTotalPts = cStats.totalPts;

    const contribHtml = `
      <div class="student-contrib-bar">
        <div class="student-contrib-stats">
          <span class="podium-rule-chip">PPT: <strong>${pPpts}</strong></span>
          <span class="podium-rule-chip">Resumos: <strong>${pRes}</strong></span>
          <span class="podium-rule-chip">Testes + Exames: <strong>${pSims}</strong></span>
          <span class="podium-rule-chip">Ideias: <strong>${pIdeas.length} (+${pIdeaPts})</strong></span>
          <span class="podium-rule-chip is-highlight">Pódio: <strong>${pTotalPts} pts</strong></span>
        </div>
        <button type="button" class="btn btn-outline btn-xs" data-award-idea-user="${escapeHtml(p.id)}">💡 +3 pts (Ideia)</button>
      </div>
    `;

    if (userAtts.length === 0) {
      els.studentDetailBody.innerHTML = contribHtml + '<div class="empty-state"><p>Este aluno ainda não completou nenhum simulador.</p></div>';
      els.studentDetailModal.classList.remove('hidden');
      return;
    }

    const bySim = new Map();
    for (let i = 0; i < userAtts.length; i++) {
      const a = userAtts[i];
      if (!bySim.has(a.simulator_id)) {
        bySim.set(a.simulator_id, {
          simId: a.simulator_id,
          teste: a.teste,
          count: 0,
          bestPct: a.pct,
          bestCertas: a.certas,
          bestTotal: a.total,
          lastPct: a.pct,
          lastCertas: a.certas,
          lastTotal: a.total,
        });
      }
      const entry = bySim.get(a.simulator_id);
      entry.count++;
      if (a.pct > entry.bestPct || (a.pct === entry.bestPct && (a.certas || 0) > (entry.bestCertas || 0))) {
        entry.bestPct = a.pct;
        entry.bestCertas = a.certas;
        entry.bestTotal = a.total;
      }
    }

    const summaryRows = Array.from(bySim.values());

    els.studentDetailBody.innerHTML = `
      ${contribHtml}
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
                const bestTxt = formatScoreFraction(r.bestCertas, r.bestTotal, r.bestPct);
                const lastTxt = formatScoreFraction(r.lastCertas, r.lastTotal, r.lastPct);
                return `
                  <tr>
                    <td><strong>${escapeHtml(title)}</strong><div class="sidebar-user-handle">${escapeHtml(r.teste || '')}</div></td>
                    <td>${r.count}</td>
                    <td><span class="score-pill ${getScorePillClass(r.bestPct)}">${escapeHtml(bestTxt)}</span></td>
                    <td><span class="score-pill ${getScorePillClass(r.lastPct)}">${escapeHtml(lastTxt)}</span></td>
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

  function renderCurrentScreen() {
    if (state.screen === 'hub') renderHub();
    else if (state.screen === 'course') renderCourseView();
    else if (state.screen === 'admin' && state.admin.loaded) renderAdminPanel();
  }

  /* ==================== EDITAR PERFIL + EXPORTAR/IMPORTAR ==================== */

  function openEditProfileModal() {
    if (!state.profile) return;
    state.editAvatar.bg = state.profile.avatar_bg || '#2563eb';
    state.editAvatar.emoji = state.profile.avatar_emoji || '🎓';
    state.editAvatar.img = state.profile.avatar_img || null;
    els.editDisplayName.value = state.profile.display_name || '';
    els.editProfileError.classList.add('hidden');
    refreshEditAvatar();
    els.editProfileModal.classList.remove('hidden');
  }

  function closeEditProfileModal() {
    els.editProfileModal.classList.add('hidden');
  }

  async function openEditSimModal(simId) {
    const sim = state.simulators.find(function (s) { return s.id === simId; });
    if (!sim || !els.editSimModal) return;

    const isAdmin = Boolean(state.profile && state.profile.role === 'admin');
    state.editingSimulator = sim;

    els.editSimSub.textContent = `${sim.courseSigla || sim.courseId.toUpperCase()} · ${sim.caminho}`;
    els.editSimTitulo.value = sim.titulo || '';
    els.editSimTeste.value = sim.teste || '';
    els.editSimTipo.value = sim.tipo || 'Treino';
    els.editSimUnidades.value = sim.unidades || '';
    els.editSimNum.value = typeof sim.numPerguntas === 'number' ? String(sim.numPerguntas) : '0';
    els.editSimError.classList.add('hidden');

    if (els.editSimAutorHint) {
      els.editSimAutorHint.textContent = isAdmin
        ? 'Escolhe o perfil registado do colega que criou este simulador para receber automaticamente os pontos no Pódio.'
        : 'Apenas o moderador pode alterar o perfil do autor.';
    }

    if (!isAdmin) {
      const curName = sim.autor || (state.profile && state.profile.display_name) || 'Estudante';
      els.editSimAutor.innerHTML = `<option value="${escapeHtml(sim.authorId || (state.user && state.user.id) || '')}" data-name="${escapeHtml(curName)}" selected>${escapeHtml(curName)}</option>`;
      els.editSimAutor.disabled = true;
      els.editSimModal.classList.remove('hidden');
      return;
    }

    els.editSimAutor.disabled = true;
    els.editSimAutor.innerHTML = '<option value="">A carregar perfis registados...</option>';
    els.editSimModal.classList.remove('hidden');

    let profiles = [];
    try {
      profiles = await window.PortalDB.getAllProfilesForAdmin();
    } catch (e) {
      profiles = (state.admin && Array.isArray(state.admin.profiles)) ? state.admin.profiles : [];
    }

    const norm = function (s) {
      return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    };
    const simAuthorNorm = norm(sim.autor);

    let matchedId = '';
    if (sim.authorId && profiles.some(function (p) { return p.id === sim.authorId; })) {
      matchedId = sim.authorId;
    } else if (simAuthorNorm) {
      const foundByName = profiles.find(function (p) {
        return norm(p.display_name) === simAuthorNorm || norm(p.username) === simAuthorNorm;
      });
      if (foundByName) matchedId = foundByName.id;
    }

    let optionsHtml = '';
    if (!matchedId && sim.autor) {
      optionsHtml += `<option value="__unlinked__" data-name="${escapeHtml(sim.autor)}" selected>${escapeHtml(sim.autor)} (sem perfil associado)</option>`;
    }
    optionsHtml += profiles.map(function (p) {
      const sel = p.id === matchedId ? ' selected' : '';
      return `<option value="${escapeHtml(p.id)}" data-name="${escapeHtml(p.display_name)}"${sel}>${escapeHtml(p.display_name)} (@${escapeHtml(p.username)})</option>`;
    }).join('');

    els.editSimAutor.innerHTML = optionsHtml || `<option value="__unlinked__" data-name="${escapeHtml(sim.autor || 'Gabriel')}">${escapeHtml(sim.autor || 'Gabriel')}</option>`;
    els.editSimAutor.disabled = false;
  }

  function closeEditSimModal() {
    state.editingSimulator = null;
    if (els.editSimModal) els.editSimModal.classList.add('hidden');
  }

  async function openEditMaterialModal(item) {
    if (!item || !els.editMatModal) return;
    const isAdmin = Boolean(state.profile && state.profile.role === 'admin');
    state.editingMaterial = item;

    const courseObj = state.courses.find(function (c) { return c.id === item.course_id; });
    const secLabel = SECTION_LABELS[item.section] || item.section;
    els.editMatSub.textContent = `${courseObj ? courseObj.sigla : String(item.course_id || '').toUpperCase()} · ${secLabel} · ${item.filename || ''}`;
    els.editMatTitulo.value = item.titulo || '';
    els.editMatGrupo.value = item.grupo || 'Geral';
    els.editMatError.classList.add('hidden');

    // Sugestões de pastas/grupos existentes
    const groups = new Set(['Geral', 'Aulas', 'Teste 1', 'Teste 2', 'Teste 3', 'Exame']);
    state.materials.forEach(function (m) {
      if (m.course_id === item.course_id && m.section === item.section && m.grupo) groups.add(m.grupo);
    });
    if (els.editMatGroupList) {
      els.editMatGroupList.innerHTML = Array.from(groups).map(function (g) {
        return `<option value="${escapeHtml(g)}"></option>`;
      }).join('');
    }

    // Cadeira
    els.editMatCourse.innerHTML = state.courses.map(function (c) {
      const sel = c.id === item.course_id ? ' selected' : '';
      return `<option value="${escapeHtml(c.id)}"${sel}>${escapeHtml(c.sigla)} · ${escapeHtml(c.nome)}</option>`;
    }).join('');
    els.editMatCourse.disabled = !isAdmin;

    if (els.editMatAutorHint) {
      els.editMatAutorHint.textContent = isAdmin
        ? 'Escolhe o perfil registado do colega autor para refletir os pontos no Pódio.'
        : 'Apenas o moderador pode alterar a cadeira ou o perfil do autor.';
    }

    if (!isAdmin) {
      const curName = item.author_name || (state.profile && state.profile.display_name) || 'Estudante';
      els.editMatAutor.innerHTML = `<option value="${escapeHtml(item.uploaded_by || (state.user && state.user.id) || '')}" data-name="${escapeHtml(curName)}" selected>${escapeHtml(curName)}</option>`;
      els.editMatAutor.disabled = true;
      els.editMatModal.classList.remove('hidden');
      setTimeout(function () { els.editMatTitulo.focus(); }, 30);
      return;
    }

    els.editMatAutor.disabled = true;
    els.editMatAutor.innerHTML = '<option value="">A carregar perfis registados...</option>';
    els.editMatModal.classList.remove('hidden');

    let profiles = [];
    try {
      profiles = await window.PortalDB.getAllProfilesForAdmin();
    } catch (e) {
      profiles = (state.admin && Array.isArray(state.admin.profiles)) ? state.admin.profiles : [];
    }

    const norm = function (s) {
      return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    };
    const itemAuthorNorm = norm(item.author_name);
    let matchedId = '';
    if (item.uploaded_by && profiles.some(function (p) { return p.id === item.uploaded_by; })) {
      matchedId = item.uploaded_by;
    } else if (itemAuthorNorm) {
      const foundByName = profiles.find(function (p) {
        return norm(p.display_name) === itemAuthorNorm || norm(p.username) === itemAuthorNorm;
      });
      if (foundByName) matchedId = foundByName.id;
    }

    let optionsHtml = '';
    if (!matchedId && item.author_name) {
      optionsHtml += `<option value="__unlinked__" data-name="${escapeHtml(item.author_name)}" selected>${escapeHtml(item.author_name)} (sem perfil associado)</option>`;
    }
    optionsHtml += profiles.map(function (p) {
      const sel = p.id === matchedId ? ' selected' : '';
      return `<option value="${escapeHtml(p.id)}" data-name="${escapeHtml(p.display_name)}"${sel}>${escapeHtml(p.display_name)} (@${escapeHtml(p.username)})</option>`;
    }).join('');

    els.editMatAutor.innerHTML = optionsHtml || `<option value="__unlinked__" data-name="${escapeHtml(item.author_name || 'Gabriel')}">${escapeHtml(item.author_name || 'Gabriel')}</option>`;
    els.editMatAutor.disabled = false;
    setTimeout(function () { els.editMatTitulo.focus(); }, 30);
  }

  function closeEditMaterialModal() {
    state.editingMaterial = null;
    if (els.editMatModal) els.editMatModal.classList.add('hidden');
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
    a.download = `progresso-ltdia-hub-${dateStr}.json`;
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

      const allowedCatalogKeys = new Set();
      for (let i = 0; i < state.simulators.length; i++) {
        const sk = state.simulators[i].storageKey;
        if (sk) {
          allowedCatalogKeys.add(sk);
          allowedCatalogKeys.add(`${sk}_stats`);
        }
      }
      const entries = Object.entries(parsed.data);
      for (let i = 0; i < entries.length; i++) {
        const k = entries[i][0];
        const v = entries[i][1];
        const isAllowed =
          allowedCatalogKeys.has(k) ||
          k.startsWith('moodle_') ||
          k.startsWith('portal_') ||
          k.startsWith('sim_') ||
          k.startsWith('fp_');
        const isBlockedKey =
          k === window.PortalSync.OWNER_UID_KEY ||
          k === 'portal_cached_profile' ||
          k === 'portal_offline_sync_queue';
        if (typeof v === 'string' && isAllowed && !isBlockedKey) {
          safeSet(k, v);
        }
      }

      if (window.PortalPrefs) {
        if (typeof window.PortalPrefs.invalidateCache === 'function') window.PortalPrefs.invalidateCache();
        const loaded = window.PortalPrefs.applyPrefs();
        state.filters.orderDir = loaded.defaultOrder === 'asc' ? 'asc' : 'desc';
        updateOrderDirButton();
      } else {
        const themeVal = safeGet(THEME_STORAGE_KEY);
        if (themeVal !== null) {
          document.documentElement.classList.toggle('dark-mode', themeVal === 'true');
        }
      }
      state.favorites = loadFavorites();

      if (state.user) {
        try {
          await window.PortalSync.pushAllLocalAttempts(state.user.id, state.simulators);
          await window.PortalSync.syncUserStateToCloud(state.user.id, {
            favorites: Array.from(state.favorites),
            dark_mode: document.documentElement.classList.contains('dark-mode'),
          });
          showToast('Progresso importado e sincronizado na nuvem ✓');
        } catch (err) {
          showToast('Importado localmente, mas falhou o envio para a nuvem.');
        }
      }

      renderCurrentScreen();
    };
    reader.readAsText(file);
  }

  /* ==================== EVENTOS ==================== */

  function bindEvents() {
    refreshSignupAvatar = setupAvatarBuilder(
      state.signupAvatar,
      els.signupAvatarPreview,
      els.signupColorPalette,
      els.signupColorCustom,
      els.signupEmojiPalette,
      els.signupEmojiCustom,
      els.signupPhotoBtn,
      els.signupPhotoClear,
      els.signupPhotoInput
    );

    refreshEditAvatar = setupAvatarBuilder(
      state.editAvatar,
      els.editAvatarPreview,
      els.editColorPalette,
      els.editColorCustom,
      els.editEmojiPalette,
      els.editEmojiCustom,
      els.editPhotoBtn,
      els.editPhotoClear,
      els.editPhotoInput
    );

    // Auth Gate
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

    els.loginBackBtn.addEventListener('click', function () { showGateView('profiles'); });
    els.signupBackBtn.addEventListener('click', function () { showGateView('profiles'); });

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
        await enterAuthenticatedApp(res.session, { freshLogin: true });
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
        await enterAuthenticatedApp(res.session, { freshLogin: true });
        showToast('Perfil criado com sucesso!');
      } catch (err) {
        els.signupError.textContent = err.message || 'Erro ao criar perfil.';
        els.signupError.classList.remove('hidden');
      } finally {
        els.signupSubmitBtn.disabled = false;
        els.signupSubmitBtn.textContent = 'Criar Perfil e Entrar';
      }
    });

    // Hub de Cadeiras
    let hubSemAnimTimer = null;

    function prefersReducedMotion() {
      return (
        document.documentElement.getAttribute('data-motion') === 'reduced' ||
        Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      );
    }

    function switchHubSemester(targetSem) {
      const nextSem = targetSem === 2 ? 2 : 1;
      if (state.hubSemester === nextSem) return;

      if (hubSemAnimTimer) {
        clearTimeout(hubSemAnimTimer);
        hubSemAnimTimer = null;
      }

      const grid = els.coursesGrid;
      const tl = els.hubTimeline;
      const sub = els.hubSemSub;

      if (!grid || prefersReducedMotion()) {
        state.hubSemester = nextSem;
        renderHub();
        return;
      }

      const goingNext = nextSem > state.hubSemester;
      const leaveCls = goingNext ? 'is-sem-leave-left' : 'is-sem-leave-right';
      const enterCls = goingNext ? 'is-sem-enter-right' : 'is-sem-enter-left';

      grid.classList.remove('is-sem-leave-left', 'is-sem-leave-right', 'is-sem-enter-left', 'is-sem-enter-right');
      if (tl) tl.classList.remove('is-tl-leave', 'is-tl-enter');
      if (sub) sub.classList.remove('is-sub-enter');

      void grid.offsetWidth;
      grid.classList.add(leaveCls);
      if (tl && !tl.classList.contains('hidden')) {
        tl.classList.add('is-tl-leave');
      }

      hubSemAnimTimer = setTimeout(function () {
        hubSemAnimTimer = null;
        if (state.screen !== 'hub') {
          grid.classList.remove('is-sem-leave-left', 'is-sem-leave-right');
          if (tl) tl.classList.remove('is-tl-leave');
          return;
        }

        state.hubSemester = nextSem;
        renderHub();

        const tiles = grid.querySelectorAll('.course-tile');
        const totalTiles = tiles.length;
        tiles.forEach(function (tile, idx) {
          const orderIdx = goingNext ? idx : Math.max(0, totalTiles - 1 - idx);
          tile.style.setProperty('--tile-i', String(orderIdx));
        });

        grid.classList.remove('is-sem-leave-left', 'is-sem-leave-right');
        void grid.offsetWidth;
        grid.classList.add(enterCls);

        if (tl && !tl.classList.contains('hidden')) {
          tl.classList.remove('is-tl-leave');
          void tl.offsetWidth;
          tl.classList.add('is-tl-enter');
        }
        if (sub && !sub.classList.contains('is-sem-inactive')) {
          void sub.offsetWidth;
          sub.classList.add('is-sub-enter');
        }

        hubSemAnimTimer = setTimeout(function () {
          hubSemAnimTimer = null;
          grid.classList.remove('is-sem-enter-left', 'is-sem-enter-right');
          if (tl) tl.classList.remove('is-tl-enter');
          if (sub) sub.classList.remove('is-sub-enter');
        }, 620);
      }, 220);
    }

    if (els.hubSemNext) els.hubSemNext.addEventListener('click', function () { switchHubSemester(2); });
    if (els.hubSemPrev) els.hubSemPrev.addEventListener('click', function () { switchHubSemester(1); });
    els.hubThemeToggle.addEventListener('click', toggleTheme);
    if (els.hubNotifBtn) els.hubNotifBtn.addEventListener('click', function (e) { e.stopPropagation(); if (window.PortalCommunity) window.PortalCommunity.toggleNotifPopover(); });
    if (els.hubPodiumBtn) els.hubPodiumBtn.addEventListener('click', openPodiumModal);
    if (els.hubPrefsBtn) els.hubPrefsBtn.addEventListener('click', openPrefsModal);
    const triggerInstall = async function () {
      if (!window.PortalPWA) return;
      const res = await window.PortalPWA.promptInstall();
      if (res && res.outcome === 'accepted') showToast('LTDIA Hub instalado com sucesso ✓');
    };
    if (els.hubInstallBtn) els.hubInstallBtn.addEventListener('click', triggerInstall);
    if (els.sidebarInstallBtn) els.sidebarInstallBtn.addEventListener('click', function () { closeMobileSidebar(); triggerInstall(); });
    els.hubEditProfileBtn.addEventListener('click', openEditProfileModal);
    els.hubLogoutBtn.addEventListener('click', handleLogout);
    els.hubAdminBtn.addEventListener('click', function () { openAdmin('hub'); });

    els.coursesGrid.addEventListener('click', function (e) {
      const tile = e.target.closest('.course-tile[data-course-id]');
      if (!tile || tile.disabled) return;
      openCourse(tile.getAttribute('data-course-id'), null);
    });

    if (els.hubTimeline) {
      els.hubTimeline.addEventListener('click', function (e) {
        const item = e.target.closest('.htl-item[data-tl-course]');
        if (!item) return;
        const cid = item.getAttribute('data-tl-course');
        const sec = item.getAttribute('data-tl-section') || null;
        openCourse(cid, sec);
      });
    }

    // Sidebar e Página da Cadeira
    els.sidebarToggle.addEventListener('click', toggleSidebarCollapse);
    els.sidebarOpen.addEventListener('click', openMobileSidebar);
    els.sidebarClose.addEventListener('click', closeMobileSidebar);
    els.sidebarOverlay.addEventListener('click', closeMobileSidebar);
    els.themeToggle.addEventListener('click', toggleTheme);
    if (els.sidebarPrefsBtn) els.sidebarPrefsBtn.addEventListener('click', openPrefsModal);
    if (els.sidebarPodiumBtn) els.sidebarPodiumBtn.addEventListener('click', function () { closeMobileSidebar(); openPodiumModal(); });
    if (els.mobileNotifBtn) els.mobileNotifBtn.addEventListener('click', function (e) { e.stopPropagation(); if (window.PortalCommunity) window.PortalCommunity.toggleNotifPopover(); });
    if (els.mobilePodiumBtn) els.mobilePodiumBtn.addEventListener('click', openPodiumModal);
    if (els.mobilePrefsBtn) els.mobilePrefsBtn.addEventListener('click', openPrefsModal);
    els.editProfileBtn.addEventListener('click', openEditProfileModal);
    els.logoutBtn.addEventListener('click', handleLogout);
    els.changeCourseBtn.addEventListener('click', openHub);
    els.navAdminBtn.addEventListener('click', function () { openAdmin('course'); });

    for (let i = 0; i < els.sectionNavBtns.length; i++) {
      els.sectionNavBtns[i].addEventListener('click', function (e) {
        setCourseSection(e.currentTarget.getAttribute('data-section'));
      });
    }

    if (els.mobileHubBtn) {
      els.mobileHubBtn.addEventListener('click', function () {
        const isMobile = window.innerWidth < 640 || (window.innerWidth < 900 && window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
        if (isMobile && window.PortalCommunity && typeof window.PortalCommunity.setChatMode === 'function') {
          window.PortalCommunity.setChatMode('closed');
        }
        openHub();
      });
    }

    if (els.mobileBottomNav) {
      els.mobileBottomNav.addEventListener('click', function (e) {
        const chatBtn = e.target.closest('[data-mobile-action="chat"]');
        if (chatBtn) {
          if (window.PortalCommunity && typeof window.PortalCommunity.setChatMode === 'function') {
            const isOpen = document.body.classList.contains('chat-dock-open') || document.body.classList.contains('chat-dock-expanded');
            window.PortalCommunity.setChatMode(isOpen ? 'closed' : 'open');
          }
          return;
        }
        const secBtn = e.target.closest('.mnav-item[data-section]');
        if (secBtn) {
          if (window.PortalCommunity && typeof window.PortalCommunity.setChatMode === 'function') {
            if (document.body.classList.contains('chat-dock-open') || document.body.classList.contains('chat-dock-expanded')) {
              window.PortalCommunity.setChatMode('closed');
            }
          }
          setCourseSection(secBtn.getAttribute('data-section'));
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    }

    // Animar acordeão apenas quando aberto manualmente pelo utilizador (zero vibração ao filtrar/fixar)
    document.addEventListener('click', function (e) {
      const sum = e.target && e.target.closest ? e.target.closest('details.test-accordion > summary') : null;
      if (!sum) return;
      const det = sum.parentElement;
      if (!det || det.open) return;
      det.classList.add('is-user-toggled');
      if (det._accAnimTimer) clearTimeout(det._accAnimTimer);
      det._accAnimTimer = setTimeout(function () {
        det.classList.remove('is-user-toggled');
        det._accAnimTimer = null;
      }, 360);
    });

    // Controlos de Lista
    els.continueDismiss.addEventListener('click', function () {
      state.continueDismissed = true;
      els.continueBanner.classList.add('hidden');
    });

    let simSearchTimer = null;
    els.searchInput.addEventListener('input', function (e) {
      state.filters.search = e.target.value;
      if (simSearchTimer) clearTimeout(simSearchTimer);
      simSearchTimer = setTimeout(renderCourseView, 140);
    });

    els.filterTipo.addEventListener('change', function (e) {
      state.filters.tipo = e.target.value;
      renderCourseView();
    });

    els.sortSelect.addEventListener('change', function (e) {
      state.filters.sort = e.target.value;
      renderCourseView();
    });

    if (els.orderDirToggle) {
      els.orderDirToggle.addEventListener('click', function () {
        state.filters.orderDir = state.filters.orderDir === 'asc' ? 'desc' : 'asc';
        updateOrderDirButton();
        renderCourseView();
      });
    }

    els.favoritesToggle.addEventListener('click', function () {
      state.filters.onlyFavorites = !state.filters.onlyFavorites;
      els.favoritesToggle.classList.toggle('active', state.filters.onlyFavorites);
      els.favoritesToggle.setAttribute('aria-pressed', state.filters.onlyFavorites ? 'true' : 'false');
      renderCourseView();
    });

    els.resetFiltersBtn.addEventListener('click', function () {
      resetFiltersState();
      renderCourseView();
    });

    // Suporte a 1 ou múltiplos PDFs diretamente na dropzone de Testes de Treino e Exame Final
    if (els.inlineSimPublisher) {
      const handleInlinePdfFiles = function (fileList) {
        const arr = Array.from(fileList || []);
        if (arr.length === 0) return false;
        const pdfs = arr.filter(function (f) { return /\.(pdf|docx|doc|odt|rtf)$/i.test(String(f.name || '')); });
        const htmls = arr.filter(function (f) { return /\.html?$/i.test(String(f.name || '')); });
        if (pdfs.length === 0) {
          if (htmls.length === 0) {
            showToast('Seleciona ficheiros ".html" (simulador) ou ".pdf/.docx" (ficha/exame).');
            return true;
          }
          return false; // deixa publisher.js tratar .html normalmente
        }

        const course = state.courses.find(function (c) { return c.id === state.activeCourseId; });
        if (!course || !window.PortalMaterials || !els.inlinePdfQueue || !state.user) return false;

        // Limpar qualquer erro anterior na dropzone HTML
        els.inlineSimPublisher.querySelectorAll('.form-error').forEach(function (el) { el.classList.add('hidden'); });

        if (els.inlinePdfQueue._pdfQueueApi && typeof els.inlinePdfQueue._pdfQueueApi.addFiles === 'function') {
          els.inlinePdfQueue._pdfQueueApi.addFiles(pdfs);
        } else {
          const sec = state.activeSection === 'exame' ? 'exame' : 'testes';
          const existingPdfs = state.materials.filter(function (m) { return m.course_id === course.id && m.section === sec; });
          const existingGroups = Array.from(new Set(
            state.simulators
              .filter(function (s) { return s.courseId === course.id && (sec === 'exame' ? isExamSim(s) : !isExamSim(s)); })
              .map(function (s) { return s.teste; })
              .concat(existingPdfs.map(function (m) { return m.grupo; }))
              .filter(Boolean)
          ));

          window.PortalMaterials.mountPdfBatchQueue(els.inlinePdfQueue, {
            course,
            section: sec,
            initialFiles: pdfs,
            existingItems: existingPdfs,
            existingGroups,
            userId: state.user.id,
            authorName: (state.profile && state.profile.display_name) || 'Estudante',
            showToast,
            onUploaded: function (rows, uploadedGroup) {
              if (!Array.isArray(rows) || rows.length === 0) return;
              state.materials = state.materials.concat(rows);
              showToast(rows.length === 1 ? '1 ficha carregada ✓' : `${rows.length} fichas carregadas ✓`);
              if (window.PortalCommunity) {
                const first = rows[0];
                const author = (state.profile && state.profile.display_name) || first.author_name || 'Colega';
                const isEx = sec === 'exame';
                const grp = uploadedGroup && uploadedGroup !== 'Geral' ? uploadedGroup : '';
                const summaryText = rows.length === 1
                  ? (isEx
                      ? `${author} adicionou o exame PDF "${first.titulo}" na cadeira "${course.sigla}"`
                      : `${author} adicionou a ficha PDF "${first.titulo}"${grp ? ` em "${grp}"` : ''} na cadeira "${course.sigla}"`)
                  : (isEx
                      ? `${author} adicionou ${rows.length} exames PDF${grp ? ` em "${grp}"` : ''} na cadeira "${course.sigla}"`
                      : `${author} adicionou ${rows.length} fichas PDF${grp ? ` em "${grp}"` : ''} na cadeira "${course.sigla}"`);
                window.PortalCommunity.logActivity({
                  userId: state.user ? state.user.id : null,
                  authorName: author,
                  actionType: isEx ? 'exame' : 'testes',
                  courseId: course.id,
                  courseSigla: course.sigla,
                  section: sec,
                  contextLabel: grp || null,
                  summary: summaryText,
                  itemCount: rows.length,
                });
              }
              renderCourseView();
            },
          });
        }
        if (htmls.length > 0) {
          showToast('PDFs adicionados à fila (carrega os .html em separado).');
        }
        return true;
      };

      els.inlineSimPublisher.addEventListener('drop', function (e) {
        if (!e.dataTransfer || !e.dataTransfer.files || e.dataTransfer.files.length === 0) return;
        if (handleInlinePdfFiles(e.dataTransfer.files)) {
          e.preventDefault();
          e.stopImmediatePropagation();
          els.inlineSimPublisher.querySelectorAll('.dropzone.is-dragover').forEach(function (d) { d.classList.remove('is-dragover'); });
        }
      }, true);

      els.inlineSimPublisher.addEventListener('change', function (e) {
        const inp = e.target;
        if (!inp || inp.tagName !== 'INPUT' || inp.type !== 'file' || !inp.files || inp.files.length === 0) return;
        if (handleInlinePdfFiles(inp.files)) {
          e.stopImmediatePropagation();
          inp.value = '';
        }
      }, true);

      if (typeof MutationObserver === 'function') {
        const pubObs = new MutationObserver(function () { syncInlinePublisherDropzone(); });
        pubObs.observe(els.inlineSimPublisher, { childList: true, subtree: true });
      }
    }

    els.simulatorsContainer.addEventListener('click', async function (e) {
      // Handlers para fichas/exames PDF dentro de Testes de Treino e Exame Final
      const simMatOpen = e.target.closest('[data-sim-mat-open]');
      if (simMatOpen) {
        const mid = simMatOpen.getAttribute('data-sim-mat-open');
        if (mid && !state.matSeen.has(String(mid))) {
          state.matSeen.add(String(mid));
          persistMaterialUserState();
          setTimeout(renderCourseView, 0);
        }
        return;
      }

      const simMatFav = e.target.closest('[data-sim-mat-fav]');
      if (simMatFav) {
        e.preventDefault();
        const mid = String(simMatFav.getAttribute('data-sim-mat-fav'));
        if (state.matFavorites.has(mid)) state.matFavorites.delete(mid);
        else state.matFavorites.add(mid);
        persistMaterialUserState();
        renderCourseView();
        return;
      }

      const simMatSeen = e.target.closest('[data-sim-mat-seen]');
      if (simMatSeen) {
        e.preventDefault();
        const mid = String(simMatSeen.getAttribute('data-sim-mat-seen'));
        if (state.matSeen.has(mid)) state.matSeen.delete(mid);
        else state.matSeen.add(mid);
        persistMaterialUserState();
        renderCourseView();
        return;
      }

      const simMatVote = e.target.closest('[data-sim-mat-vote]');
      if (simMatVote && state.user && window.PortalMaterials) {
        e.preventDefault();
        const mid = simMatVote.getAttribute('data-sim-mat-vote');
        const uid = state.user.id;
        const wasVoted = state.materialVotes.some(function (v) { return v.material_id === mid && v.user_id === uid; });
        simMatVote.disabled = true;
        try {
          const nowVoted = await window.PortalMaterials.toggleMaterialVote(mid, uid, wasVoted);
          state.materialVotes = state.materialVotes.filter(function (v) { return !(v.material_id === mid && v.user_id === uid); });
          if (nowVoted) state.materialVotes.push({ material_id: mid, user_id: uid });
          renderCourseView();
        } catch (err) {
          showToast(err.message || 'Erro ao registar voto.');
          renderCourseView();
        }
        return;
      }

      const simMatChat = e.target.closest('[data-sim-mat-chat]');
      if (simMatChat) {
        e.preventDefault();
        const mid = simMatChat.getAttribute('data-sim-mat-chat');
        const found = state.materials.find(function (m) { return m.id === mid; });
        const course = state.courses.find(function (c) { return c.id === state.activeCourseId; });
        if (found && course && window.PortalCommunity && typeof window.PortalCommunity.attachRefToChat === 'function') {
          window.PortalCommunity.attachRefToChat({
            t: found.section,
            k: 'mat',
            c: course.id,
            s: course.sigla,
            sec: found.section,
            id: found.id,
            n: found.titulo,
          });
          showToast(`Anexado ao chat: "${found.titulo}"`);
        }
        return;
      }

      const simMatCopy = e.target.closest('[data-sim-mat-copy]');
      if (simMatCopy) {
        e.preventDefault();
        const mid = simMatCopy.getAttribute('data-sim-mat-copy');
        const absUrl = new URL(`material.html?id=${encodeURIComponent(mid)}`, window.location.href).href;
        const ok = U.copyTextToClipboard ? await U.copyTextToClipboard(absUrl) : false;
        showToast(ok ? 'Link copiado ✓' : 'Não foi possível copiar o link.');
        return;
      }

      const simMatDl = e.target.closest('[data-sim-mat-download]');
      if (simMatDl && window.PortalMaterials) {
        e.preventDefault();
        const mid = simMatDl.getAttribute('data-sim-mat-download');
        const found = state.materials.find(function (m) { return m.id === mid; });
        if (found) window.PortalMaterials.downloadMaterialFile(found, showToast);
        return;
      }

      const simMatEdit = e.target.closest('[data-sim-mat-edit]');
      if (simMatEdit) {
        e.preventDefault();
        const mid = simMatEdit.getAttribute('data-sim-mat-edit');
        const found = state.materials.find(function (m) { return m.id === mid; });
        if (found) openEditMaterialModal(found);
        return;
      }

      const simMatDel = e.target.closest('[data-sim-mat-delete]');
      if (simMatDel && window.PortalMaterials) {
        e.preventDefault();
        const mid = simMatDel.getAttribute('data-sim-mat-delete');
        const found = state.materials.find(function (m) { return m.id === mid; });
        if (!found) return;
        if (!window.confirm(`Apagar permanentemente "${found.titulo}"?`)) return;
        simMatDel.disabled = true;
        simMatDel.setAttribute('aria-busy', 'true');
        try {
          await window.PortalMaterials.deleteMaterial(found);
          state.materials = state.materials.filter(function (m) { return m.id !== mid; });
          showToast('Ficheiro PDF apagado ✓');
          renderCourseView();
        } catch (err) {
          showToast(err.message || 'Erro ao apagar ficheiro.');
          simMatDel.disabled = false;
          simMatDel.removeAttribute('aria-busy');
        }
        return;
      }

      const starBtn = e.target.closest('.star-btn[data-fav-id]');
      if (starBtn) {
        e.preventDefault();
        toggleFavorite(starBtn.getAttribute('data-fav-id'));
        return;
      }

      /* SIM_LIST_HANDLERS_V2 */
      const chatSimBtn = e.target.closest('[data-sim-chat-id]');
      if (chatSimBtn) {
        e.preventDefault();
        const simId = chatSimBtn.getAttribute('data-sim-chat-id');
        const sim = state.simulators.find(function (s) { return s.id === simId; });
        if (sim && window.PortalCommunity && typeof window.PortalCommunity.attachRefToChat === 'function') {
          const isEx = isExamSim(sim);
          const title = cleanTitle(sim.titulo);
          window.PortalCommunity.attachRefToChat({
            t: isEx ? 'exame' : 'testes',
            c: sim.courseId,
            s: sim.courseSigla,
            sec: isEx ? 'exame' : 'testes',
            id: sim.id,
            n: title,
          });
          showToast(`Anexado ao chat: "${title}"`);
        }
        return;
      }
      const copySimLinkBtn = e.target.closest('[data-sim-copy-link]');
      if (copySimLinkBtn) {
        e.preventDefault();
        const simId = copySimLinkBtn.getAttribute('data-sim-copy-link');
        const sim = state.simulators.find(function (s) { return s.id === simId; });
        if (sim) {
          const absUrl = new URL(getSimulatorUrl(sim), window.location.href).href;
          Promise.resolve(U.copyTextToClipboard ? U.copyTextToClipboard(absUrl) : false).then(function (ok) {
            showToast(ok ? 'Link copiado ✓' : 'Não foi possível copiar o link.');
          });
        }
        return;
      }

      const editSimBtn = e.target.closest('[data-sim-edit-id]');
      if (editSimBtn) {
        e.preventDefault();
        openEditSimModal(editSimBtn.getAttribute('data-sim-edit-id'));
        return;
      }

      const delBtn = e.target.closest('[data-sim-delete-id]');
      if (delBtn) {
        e.preventDefault();
        const simId = delBtn.getAttribute('data-sim-delete-id');
        const courseId = delBtn.getAttribute('data-sim-delete-course');
        const sim = state.simulators.find(function (s) { return s.id === simId; });
        const label = sim ? cleanTitle(sim.titulo) : simId;
        if (!window.confirm(`Tens a certeza de que queres apagar "${label}" do LTDIA Hub?`)) return;
        delBtn.disabled = true;
        delBtn.setAttribute('aria-busy', 'true');
        window.PortalDB.deleteSimulator(courseId, simId)
          .then(function () {
            state.simulators = state.simulators.filter(function (s) { return s.id !== simId; });
            state.inlinePublisherKey = '';
            showToast('Simulador apagado ✓ (Pages atualiza em ~45s)');
            renderCourseView();
          })
          .catch(function (err) {
            showToast(err.message || 'Erro ao apagar simulador.');
            delBtn.disabled = false;
            delBtn.removeAttribute('aria-busy');
          });
        return;
      }

      const openLink = e.target.closest('.sim-open-link[data-sim-id]');
      if (openLink) {
        const simId = openLink.getAttribute('data-sim-id');
        const sim = state.simulators.find(function (s) { return s.id === simId; });
        if (sim) recordLastOpened(sim);
      }
    });

    // Exportar / Importar
    els.exportBtn.addEventListener('click', exportProgress);
    els.importBtn.addEventListener('click', function () {
      els.importFileInput.value = '';
      els.importFileInput.click();
    });
    els.importFileInput.addEventListener('change', function (e) {
      handleImportFile(e.target.files && e.target.files[0]);
    });

    // Moderação
    els.adminBackBtn.addEventListener('click', function () {
      if (state.adminReturnScreen === 'course' && state.activeCourseId) {
        sessionSet(SESSION_SCREEN_KEY, 'course');
        setScreen('course');
        renderCourseView();
      } else {
        openHub();
      }
    });

    els.adminRefreshBtn.addEventListener('click', loadAdminData);

    for (let i = 0; i < els.adminTabBtns.length; i++) {
      els.adminTabBtns[i].addEventListener('click', function (e) {
        const nextTab = e.currentTarget.getAttribute('data-admin-tab');
        const changed = state.admin.tab !== nextTab;
        state.admin.tab = nextTab;
        sessionSet(SESSION_ADMIN_TAB_KEY, state.admin.tab);
        renderAdminPanel();
        if (changed) triggerOnceAnim(els.adminContent, 'is-section-enter', 360);
      });
    }

    els.adminSearchInput.addEventListener('input', function (e) {
      state.admin.search = e.target.value;
      if (state.admin.tab === 'courses' || state.admin.tab === 'ideas') {
        const q = state.admin.search.trim().toLowerCase();
        els.adminContent.querySelectorAll('table.admin-table tbody tr').forEach(function (tr) {
          if (tr.querySelector('td[colspan]')) return;
          tr.style.display = (!q || tr.textContent.toLowerCase().includes(q)) ? '' : 'none';
        });
        return;
      }
      renderAdminPanel();
    });

    els.adminContent.addEventListener('click', async function (e) {
      /* MOD_HANDLERS_V2 */
      const delProfBtn = e.target.closest('[data-delete-profile-id]');
      if (delProfBtn) {
        e.stopPropagation();
        const targetId = delProfBtn.getAttribute('data-delete-profile-id');
        const target = state.admin.profiles.find(function (p) { return p.id === targetId; });
        if (!target) return;
        const typed = window.prompt(
          `Eliminar permanentemente o perfil "${target.display_name}" (@${target.username}) e todas as suas tentativas?\n\n` +
          `Escreve "${target.username}" para confirmar:`
        );
        if (typed === null) return;
        if (typed.trim().toLowerCase() !== target.username.toLowerCase()) {
          showToast('Eliminação cancelada (identificador não corresponde).');
          return;
        }
        delProfBtn.disabled = true;
        delProfBtn.textContent = 'A apagar...';
        try {
          await window.PortalDB.deleteProfile(targetId);
          state.admin.profiles = state.admin.profiles.filter(function (p) { return p.id !== targetId; });
          state.admin.attempts = state.admin.attempts.filter(function (a) { return a.user_id !== targetId; });
          state.publicProfiles = (state.publicProfiles || []).filter(function (p) { return p.username !== target.username; });
          showToast(`Perfil "@${target.username}" eliminado ✓`);
          renderAdminPanel();
        } catch (err) {
          showToast(err.message || 'Erro ao eliminar perfil.');
          delProfBtn.disabled = false;
          delProfBtn.textContent = 'Apagar';
        }
        return;
      }

      const adminMatEdit = e.target.closest('[data-admin-mat-edit]');
      if (adminMatEdit) {
        e.stopPropagation();
        const mid = adminMatEdit.getAttribute('data-admin-mat-edit');
        const found = state.materials.find(function (m) { return m.id === mid; });
        if (found) openEditMaterialModal(found);
        return;
      }

      const adminMatDel = e.target.closest('[data-admin-mat-delete]');
      if (adminMatDel) {
        e.stopPropagation();
        const mid = adminMatDel.getAttribute('data-admin-mat-delete');
        const found = state.materials.find(function (m) { return m.id === mid; });
        if (!found || !window.PortalMaterials) return;
        if (!window.confirm(`Apagar permanentemente "${found.titulo}"?`)) return;
        adminMatDel.disabled = true;
        adminMatDel.textContent = 'A apagar...';
        try {
          await window.PortalMaterials.deleteMaterial(found);
          state.materials = state.materials.filter(function (m) { return m.id !== mid; });
          showToast('Material apagado ✓');
          renderAdminMaterialsTab();
        } catch (err) {
          showToast(err.message || 'Erro ao apagar material.');
          adminMatDel.disabled = false;
          adminMatDel.textContent = 'Apagar';
        }
        return;
      }

      const toggleNoticeBtn = e.target.closest('[data-toggle-course-notice]');
      if (toggleNoticeBtn) {
        e.stopPropagation();
        const cid = toggleNoticeBtn.getAttribute('data-toggle-course-notice');
        const c = state.courses.find(function (x) { return x.id === cid; });
        const currentlyOn = Boolean(getActiveCourseNotice(cid));
        toggleNoticeBtn.disabled = true;
        try {
          await saveCourseNotice(cid, !currentlyOn);
          showToast(!currentlyOn
            ? `Aviso amarelo ativado em ${c ? c.sigla : cid} ✓`
            : `Aviso removido de ${c ? c.sigla : cid} ✓`);
          renderAdminCoursesTab();
        } catch (err) {
          showToast(err.message || 'Erro ao atualizar aviso.');
          toggleNoticeBtn.disabled = false;
        }
        return;
      }

      const editNoticeBtn = e.target.closest('[data-edit-course-notice]');
      if (editNoticeBtn) {
        e.stopPropagation();
        const cid = editNoticeBtn.getAttribute('data-edit-course-notice');
        const c = state.courses.find(function (x) { return x.id === cid; });
        const curMsg = getActiveCourseNotice(cid) || DEFAULT_COURSE_NOTICE;
        const nextMsg = window.prompt(
          `Texto curto do aviso amarelo em "${c ? c.sigla : cid}" (máx. 28 carateres):`,
          curMsg
        );
        if (nextMsg === null) return;
        const clean = nextMsg.trim().slice(0, 28);
        if (!clean) return;
        editNoticeBtn.disabled = true;
        try {
          await saveCourseNotice(cid, true, clean);
          showToast(`Texto do aviso atualizado em ${c ? c.sigla : cid} ✓`);
          renderAdminCoursesTab();
        } catch (err) {
          showToast(err.message || 'Erro ao atualizar texto do aviso.');
          editNoticeBtn.disabled = false;
        }
        return;
      }

      const editCourseBtn = e.target.closest('[data-edit-course]');
      if (editCourseBtn) {
        e.stopPropagation();
        state.admin.editingCourseId = editCourseBtn.getAttribute('data-edit-course');
        state.admin.courseError = '';
        renderAdminCoursesTab();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      const delCourseBtn = e.target.closest('[data-delete-course-id]');
      if (delCourseBtn) {
        e.stopPropagation();
        const cid = delCourseBtn.getAttribute('data-delete-course-id');
        const c = state.courses.find(function (x) { return x.id === cid; });
        if (!c) return;
        const simCount = state.simulators.filter(function (s) { return s.courseId === cid; }).length;
        const matCount = state.materials.filter(function (m) { return m.course_id === cid; }).length;
        const hasContent = simCount > 0 || matCount > 0;

        if (hasContent) {
          const typed = window.prompt(
            `ATENÇÃO: "${c.sigla}" tem ${simCount} simulador(es) e ${matCount} material(ais).\n` +
            `Apagar vai remover permanentemente a cadeira e todos esses conteúdos do GitHub e do Supabase.\n\n` +
            `Escreve "${c.sigla}" para confirmar:`
          );
          if (typed === null || typed.trim() !== c.sigla) {
            if (typed !== null) showToast('Confirmação cancelada (sigla não corresponde).');
            return;
          }
        } else {
          if (!window.confirm(`Apagar a cadeira vazia "${c.sigla} · ${c.nome}"?`)) return;
        }

        delCourseBtn.disabled = true;
        delCourseBtn.textContent = 'A apagar...';
        try {
          const res = await window.PortalDB.deleteCourse(cid, hasContent);
          state.courses = (res && Array.isArray(res.courses))
            ? res.courses
            : state.courses.filter(function (x) { return x.id !== cid; });
          state.simulators = state.simulators.filter(function (s) { return s.courseId !== cid; });
          state.materials = state.materials.filter(function (m) { return m.course_id !== cid; });
          if (state.activeCourseId === cid) {
            state.activeCourseId = null;
            state.adminReturnScreen = 'hub';
            sessionRemove(SESSION_COURSE_KEY);
          }
          if (state.admin.editingCourseId === cid) state.admin.editingCourseId = null;
          showToast(`Cadeira "${c.sigla}" removida ✓ (Pages atualiza em ~45s)`);
          renderAdminCoursesTab();
        } catch (err) {
          showToast(err.message || 'Erro ao apagar cadeira.');
          delCourseBtn.disabled = false;
          delCourseBtn.textContent = 'Apagar';
        }
        return;
      }

      const delIdeaBtn = e.target.closest('[data-delete-idea-id]');
      if (delIdeaBtn) {
        e.stopPropagation();
        const ideaId = delIdeaBtn.getAttribute('data-delete-idea-id');
        const found = (state.featureIdeas || []).find(function (x) { return x.id === ideaId; });
        if (!window.confirm(`Remover os pontos da ideia "${found ? found.titulo : ''}"?`)) return;
        delIdeaBtn.disabled = true;
        delIdeaBtn.textContent = 'A remover...';
        try {
          await window.PortalPodium.deleteFeatureIdea(ideaId);
          state.featureIdeas = (state.featureIdeas || []).filter(function (x) { return x.id !== ideaId; });
          showToast('Registo de ideia removido ✓');
          renderAdminIdeasTab();
        } catch (err) {
          showToast(err.message || 'Erro ao remover ideia.');
          delIdeaBtn.disabled = false;
          delIdeaBtn.textContent = 'Remover';
        }
        return;
      }

      const adminEditSimBtn = e.target.closest('[data-admin-edit-sim]');
      if (adminEditSimBtn) {
        e.stopPropagation();
        openEditSimModal(adminEditSimBtn.getAttribute('data-admin-edit-sim'));
        return;
      }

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
          renderAdminPanel();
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

    // Modal Editar Perfil
    els.editProfileClose.addEventListener('click', closeEditProfileModal);
    els.editProfileCancel.addEventListener('click', closeEditProfileModal);
    els.editProfileModal.addEventListener('click', function (e) {
      if (e.target === els.editProfileModal) closeEditProfileModal();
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
        safeSet('portal_cached_profile', JSON.stringify(updated));
        if (Array.isArray(state.featureIdeas) && state.user) {
          state.featureIdeas = state.featureIdeas.map(function (it) {
            return it.user_id === state.user.id ? Object.assign({}, it, { author_name: updated.display_name }) : it;
          });
        }
        if (Array.isArray(state.publicProfiles) && state.profile) {
          state.publicProfiles = state.publicProfiles.map(function (p) {
            return p.username === updated.username ? Object.assign({}, p, updated) : p;
          });
        }
        if (Array.isArray(state.materials) && state.user) {
          state.materials = state.materials.map(function (m) {
            return m.uploaded_by === state.user.id ? Object.assign({}, m, { author_name: updated.display_name }) : m;
          });
        }
        if (window.PortalCommunity) window.PortalCommunity.updateContext({ currentProfile: state.profile, publicProfiles: state.publicProfiles });
        renderUserIdentity();
        renderCurrentScreen();
        closeEditProfileModal();
        showToast('Perfil atualizado ✓');
      } catch (err) {
        els.editProfileError.textContent = err.message || 'Erro ao atualizar perfil.';
        els.editProfileError.classList.remove('hidden');
      } finally {
        els.editProfileSave.disabled = false;
      }
    });

    // Modal Detalhe do Aluno
    els.studentDetailClose.addEventListener('click', function () {
      els.studentDetailModal.classList.add('hidden');
    });
    els.studentDetailModal.addEventListener('click', function (e) {
      if (e.target === els.studentDetailModal) {
        els.studentDetailModal.classList.add('hidden');
        return;
      }
      const awardBtn = e.target.closest('[data-award-idea-user]');
      if (awardBtn) {
        state.admin.ideaPreselectUserId = awardBtn.getAttribute('data-award-idea-user');
        state.admin.tab = 'ideas';
        sessionSet(SESSION_ADMIN_TAB_KEY, 'ideas');
        els.studentDetailModal.classList.add('hidden');
        renderAdminPanel();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });

    if (els.prefsModalClose) els.prefsModalClose.addEventListener('click', closePrefsModal);
    if (els.prefsModal) {
      els.prefsModal.addEventListener('click', function (e) {
        if (e.target === els.prefsModal) closePrefsModal();
      });
    }

    if (els.podiumModalClose) els.podiumModalClose.addEventListener('click', closePodiumModal);
    if (els.podiumModal) {
      els.podiumModal.addEventListener('click', function (e) {
        if (e.target === els.podiumModal) closePodiumModal();
      });
    }

    if (els.editSimClose) els.editSimClose.addEventListener('click', closeEditSimModal);
    if (els.editSimCancel) els.editSimCancel.addEventListener('click', closeEditSimModal);
    if (els.editSimModal) {
      els.editSimModal.addEventListener('click', function (e) {
        if (e.target === els.editSimModal) closeEditSimModal();
      });
    }
    if (els.editSimForm) {
      els.editSimForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        const sim = state.editingSimulator;
        if (!sim) return;

        els.editSimError.classList.add('hidden');
        els.editSimSave.disabled = true;
        els.editSimSave.textContent = 'A guardar...';

        try {
          const selOpt = els.editSimAutor.options && els.editSimAutor.options[els.editSimAutor.selectedIndex];
          const chosenVal = els.editSimAutor.value || '';
          const chosenName = (selOpt && selOpt.getAttribute('data-name')) || sim.autor || '';
          const chosenId = (chosenVal && chosenVal !== '__unlinked__') ? chosenVal : undefined;

          const res = await window.PortalDB.updateSimulator(sim.courseId, sim.id, {
            titulo: els.editSimTitulo.value.trim(),
            teste: els.editSimTeste.value.trim(),
            tipo: els.editSimTipo.value,
            unidades: els.editSimUnidades.value.trim(),
            numPerguntas: parseInt(els.editSimNum.value || '0', 10) || 0,
            autor: chosenName.trim(),
            authorId: chosenId,
          });

          const updatedSim = Object.assign({}, sim, (res && res.simulator) || {});
          state.simulators = state.simulators.map(function (s) {
            return s.id === sim.id ? updatedSim : s;
          });
          state.inlinePublisherKey = '';
          closeEditSimModal();
          showToast('Simulador atualizado no GitHub ✓ (Pages atualiza em ~45s)');
          renderCurrentScreen();
        } catch (err) {
          els.editSimError.textContent = err.message || 'Erro ao atualizar simulador.';
          els.editSimError.classList.remove('hidden');
        } finally {
          els.editSimSave.disabled = false;
          els.editSimSave.textContent = 'Guardar alterações';
        }
      });
    }

    if (els.editMatClose) els.editMatClose.addEventListener('click', closeEditMaterialModal);
    if (els.editMatCancel) els.editMatCancel.addEventListener('click', closeEditMaterialModal);
    if (els.editMatModal) {
      els.editMatModal.addEventListener('click', function (e) {
        if (e.target === els.editMatModal) closeEditMaterialModal();
      });
    }
    if (els.editMatForm) {
      els.editMatForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        const item = state.editingMaterial;
        if (!item || !window.PortalMaterials) return;
        const isAdmin = Boolean(state.profile && state.profile.role === 'admin');

        els.editMatError.classList.add('hidden');
        els.editMatSave.disabled = true;
        els.editMatSave.textContent = 'A guardar...';

        try {
          const patch = {
            titulo: els.editMatTitulo.value.trim(),
            grupo: els.editMatGrupo.value.trim() || 'Geral',
          };
          if (isAdmin) {
            if (els.editMatCourse && els.editMatCourse.value) {
              patch.course_id = els.editMatCourse.value;
            }
            if (els.editMatAutor && els.editMatAutor.options && els.editMatAutor.selectedIndex >= 0) {
              const opt = els.editMatAutor.options[els.editMatAutor.selectedIndex];
              const chosenVal = els.editMatAutor.value;
              const chosenName = opt.getAttribute('data-name');
              if (chosenName) patch.author_name = chosenName;
              if (chosenVal && chosenVal !== '__unlinked__') patch.uploaded_by = chosenVal;
            }
          }

          const updated = await window.PortalMaterials.updateMaterialMeta(item.id, patch);
          state.materials = state.materials.map(function (m) {
            return m.id === updated.id ? updated : m;
          });
          closeEditMaterialModal();
          showToast('Material atualizado ✓');
          renderCurrentScreen();
        } catch (err) {
          els.editMatError.textContent = err.message || 'Erro ao atualizar material.';
          els.editMatError.classList.remove('hidden');
        } finally {
          els.editMatSave.disabled = false;
          els.editMatSave.textContent = 'Guardar alterações';
        }
      });
    }

    window.addEventListener('resize', syncDesktopSplitRail);

    // Gesto/botão Voltar nativo no telemóvel (Android / PWA)
    window.addEventListener('popstate', function () {
      if (!state.user) return;
      if (els.editMatModal && !els.editMatModal.classList.contains('hidden')) {
        closeEditMaterialModal();
        try { window.history.pushState({ ltdiaScreen: state.screen }, '', window.location.pathname); } catch (e) {}
        return;
      }
      if (els.editSimModal && !els.editSimModal.classList.contains('hidden')) {
        closeEditSimModal();
        try { window.history.pushState({ ltdiaScreen: state.screen }, '', window.location.pathname); } catch (e) {}
        return;
      }
      if (els.podiumModal && !els.podiumModal.classList.contains('hidden')) {
        closePodiumModal();
        try { window.history.pushState({ ltdiaScreen: state.screen }, '', window.location.pathname); } catch (e) {}
        return;
      }
      if (els.prefsModal && !els.prefsModal.classList.contains('hidden')) {
        closePrefsModal();
        try { window.history.pushState({ ltdiaScreen: state.screen }, '', window.location.pathname); } catch (e) {}
        return;
      }
      if (!els.editProfileModal.classList.contains('hidden')) {
        closeEditProfileModal();
        try { window.history.pushState({ ltdiaScreen: state.screen }, '', window.location.pathname); } catch (e) {}
        return;
      }
      if (!els.studentDetailModal.classList.contains('hidden')) {
        els.studentDetailModal.classList.add('hidden');
        try { window.history.pushState({ ltdiaScreen: state.screen }, '', window.location.pathname); } catch (e) {}
        return;
      }
      if (els.sidebar.classList.contains('open')) {
        closeMobileSidebar();
        try { window.history.pushState({ ltdiaScreen: state.screen }, '', window.location.pathname); } catch (e) {}
        return;
      }
      if (window.PortalCommunity && typeof window.PortalCommunity.closeOverlayForBack === 'function' && window.PortalCommunity.closeOverlayForBack()) {
        try { window.history.pushState({ ltdiaScreen: state.screen }, '', window.location.pathname); } catch (e) {}
        return;
      }
      state._fromPopstate = true;
      try {
        if (state.screen === 'admin') {
          if (state.adminReturnScreen === 'course' && state.activeCourseId) {
            sessionSet(SESSION_SCREEN_KEY, 'course');
            setScreen('course');
            renderCourseView();
          } else {
            openHub();
          }
        } else if (state.screen === 'course') {
          openHub();
        }
      } finally {
        state._fromPopstate = false;
      }
    });

    // Impedir que largar um ficheiro ligeiramente fora da dropzone navegue para fora da app
    window.addEventListener('dragover', function (e) {
      if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
        e.preventDefault();
      }
    });
    window.addEventListener('drop', function (e) {
      if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
        const tgt = e.target && e.target.nodeType === 1 ? e.target : (e.target && e.target.parentElement);
        if (!tgt || !tgt.closest('.dropzone')) {
          e.preventDefault();
        }
      }
    });

    // Paleta rápida Ctrl+K (pesquisa global em cadeiras, PPT, resumos, testes e exames)
    let cmdkAllEntries = [];
    let cmdkItems = [];
    let cmdkIndex = 0;

    function rebuildCmdkCache() {
      const entries = [];
      for (let i = 0; i < state.courses.length; i++) {
        const c = state.courses[i];
        entries.push({ kind: 'course', badge: '📚 Cadeira', badgeCls: 'badge-tipo-oficial', sigla: c.sigla, title: c.nome, c: c.id });
      }
      const cat = getCatalogItemsForChat();
      const metaMap = {
        powerpoint: { badge: '📊 PPT', cls: 'badge-ext-ppt' },
        resumos: { badge: '📝 Resumo', cls: 'badge-ext-html' },
        testes: { badge: '🎯 Teste', cls: 'badge-tipo-treino' },
        exame: { badge: '🎓 Exame', cls: 'badge-tipo-exame' },
      };
      for (let i = 0; i < cat.length; i++) {
        const it = cat[i];
        const m = metaMap[it.t] || metaMap.testes;
        entries.push({ kind: 'ref', badge: m.badge, badgeCls: m.cls, sigla: it.s, title: it.n, ref: it });
      }
      cmdkAllEntries = entries;
    }

    function filterCmdkEntries(query) {
      const q = String(query || '').trim().toLowerCase();
      return cmdkAllEntries.filter(function (en) {
        if (!q) return true;
        return `${en.title} ${en.sigla} ${en.badge}`.toLowerCase().includes(q);
      }).slice(0, 30);
    }

    function hasAnyOtherModalOpen() {
      return [
        els.editProfileModal,
        els.studentDetailModal,
        els.prefsModal,
        els.podiumModal,
        els.editSimModal,
        els.editMatModal,
      ].some(function (m) { return m && !m.classList.contains('hidden'); });
    }

    function renderCmdkList() {
      if (!els.cmdkList) return;
      cmdkItems = filterCmdkEntries(els.cmdkInput ? els.cmdkInput.value : '');
      if (cmdkIndex >= cmdkItems.length) cmdkIndex = Math.max(0, cmdkItems.length - 1);
      if (cmdkItems.length === 0) {
        els.cmdkList.innerHTML = '<div class="cmdk-empty">Nenhum resultado encontrado.</div>';
        return;
      }
      els.cmdkList.innerHTML = cmdkItems.map(function (it, idx) {
        return `
          <button type="button" class="cmdk-item ${idx === cmdkIndex ? 'is-selected' : ''}" data-cmdk-idx="${idx}">
            <span class="badge ${it.badgeCls}">${it.badge}</span>
            <span class="comm-course-tag">${escapeHtml(it.sigla)}</span>
            <span class="cmdk-item-title">${escapeHtml(it.title)}</span>
          </button>
        `;
      }).join('');
    }

    function openCmdkModal() {
      if (!els.cmdkModal || !state.user || hasAnyOtherModalOpen()) return;
      rebuildCmdkCache();
      cmdkIndex = 0;
      if (els.cmdkInput) els.cmdkInput.value = '';
      renderCmdkList();
      els.cmdkModal.classList.remove('hidden');
      setTimeout(function () { if (els.cmdkInput) els.cmdkInput.focus(); }, 20);
    }

    function closeCmdkModal() {
      if (els.cmdkModal) els.cmdkModal.classList.add('hidden');
    }

    function selectCmdkItem(idx) {
      const it = cmdkItems[idx];
      if (!it) return;
      closeCmdkModal();
      if (it.kind === 'course') openCourse(it.c, null);
      else if (it.ref) focusItemByRef(it.ref);
    }

    if (els.hubSearchBtn) els.hubSearchBtn.addEventListener('click', openCmdkModal);
    if (els.sidebarSearchBtn) els.sidebarSearchBtn.addEventListener('click', function () { closeMobileSidebar(); openCmdkModal(); });
    if (els.mobileSearchBtn) els.mobileSearchBtn.addEventListener('click', openCmdkModal);
    if (els.cmdkClose) els.cmdkClose.addEventListener('click', closeCmdkModal);
    if (els.cmdkModal) {
      els.cmdkModal.addEventListener('click', function (e) {
        if (e.target === els.cmdkModal) closeCmdkModal();
      });
    }
    if (els.cmdkInput) {
      els.cmdkInput.addEventListener('input', function () {
        cmdkIndex = 0;
        renderCmdkList();
      });
      els.cmdkInput.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          if (cmdkItems.length) { cmdkIndex = (cmdkIndex + 1) % cmdkItems.length; renderCmdkList(); }
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          if (cmdkItems.length) { cmdkIndex = (cmdkIndex - 1 + cmdkItems.length) % cmdkItems.length; renderCmdkList(); }
        } else if (e.key === 'Enter') {
          e.preventDefault();
          selectCmdkItem(cmdkIndex);
        }
      });
    }
    if (els.cmdkList) {
      els.cmdkList.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-cmdk-idx]');
        if (btn) selectCmdkItem(parseInt(btn.getAttribute('data-cmdk-idx'), 10));
      });
    }

    // Atalhos Ctrl+K / ⌘+K, "/" para pesquisar na lista e Escape
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && String(e.key || '').toLowerCase() === 'k') {
        if (state.user) {
          e.preventDefault();
          if (els.cmdkModal && !els.cmdkModal.classList.contains('hidden')) closeCmdkModal();
          else if (!hasAnyOtherModalOpen()) openCmdkModal();
        }
        return;
      }
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && state.user && state.screen === 'course') {
        const activeTag = (document.activeElement && document.activeElement.tagName || '').toUpperCase();
        const isTyping = activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT' || (document.activeElement && document.activeElement.isContentEditable);
        if (!isTyping && !hasAnyOtherModalOpen() && (!els.cmdkModal || els.cmdkModal.classList.contains('hidden'))) {
          const searchEl = (state.activeSection === 'powerpoint' || state.activeSection === 'resumos')
            ? document.getElementById('mat-search-input')
            : els.searchInput;
          if (searchEl) {
            e.preventDefault();
            searchEl.focus();
            searchEl.select();
          }
          return;
        }
      }
      if (e.key !== 'Escape') return;
      if (document.activeElement && (document.activeElement === els.searchInput || document.activeElement.id === 'mat-search-input')) {
        if (document.activeElement.value) {
          document.activeElement.value = '';
          document.activeElement.dispatchEvent(new Event('input', { bubbles: true }));
          return;
        }
        document.activeElement.blur();
        return;
      }
      if (els.cmdkModal && !els.cmdkModal.classList.contains('hidden')) closeCmdkModal();
      else if (els.editMatModal && !els.editMatModal.classList.contains('hidden')) closeEditMaterialModal();
      else if (els.editSimModal && !els.editSimModal.classList.contains('hidden')) closeEditSimModal();
      else if (els.podiumModal && !els.podiumModal.classList.contains('hidden')) closePodiumModal();
      else if (els.prefsModal && !els.prefsModal.classList.contains('hidden')) closePrefsModal();
      else if (!els.editProfileModal.classList.contains('hidden')) closeEditProfileModal();
      else if (!els.studentDetailModal.classList.contains('hidden')) els.studentDetailModal.classList.add('hidden');
      else if (els.sidebar.classList.contains('open')) closeMobileSidebar();
    });

    function refreshIfSafeScreen() {
      if (!state.user) return;
      // Em PowerPoint/Resumos evita destruir a fila de upload ou a pesquisa ativa ao mudar de janela
      if (state.screen === 'course' && (state.activeSection === 'powerpoint' || state.activeSection === 'resumos')) {
        return;
      }
      if (els.inlinePdfQueue && !els.inlinePdfQueue.classList.contains('hidden')) {
        return;
      }
      if (state.screen === 'hub' || state.screen === 'course') {
        renderCurrentScreen();
      }
    }

    window.addEventListener('storage', function (e) {
      if (e.key === THEME_STORAGE_KEY) {
        if (window.PortalPrefs) window.PortalPrefs.applyPrefs();
        else document.documentElement.classList.toggle('dark-mode', e.newValue !== 'false');
        return;
      }
      if (e.key === 'portal_prefs') {
        if (window.PortalPrefs) {
          if (typeof window.PortalPrefs.invalidateCache === 'function') window.PortalPrefs.invalidateCache();
          window.PortalPrefs.applyPrefs();
        }
        state.matFavorites = loadPrefSet('matFavorites');
        state.matSeen = loadPrefSet('matSeen');
        refreshIfSafeScreen();
        return;
      }
      if (e.key === FAVORITES_KEY) {
        state.favorites = loadFavorites();
      }
      refreshIfSafeScreen();
    });

    window.addEventListener('focus', function () {
      refreshIfSafeScreen();
    });

    window.addEventListener('online', async function () {
      syncOfflineBanner();
      if (!state.user || !window.PortalSync) return;
      const res = await window.PortalSync.flushOfflineQueue(state.user.id, state.simulators).catch(function () {
        return { flushed: 0, remaining: 0 };
      });
      syncOfflineBanner();
      if (res && res.flushed > 0) {
        showToast(`${res.flushed} ${res.flushed === 1 ? 'simulador offline sincronizado' : 'simuladores offline sincronizados'} na nuvem ✓`);
        renderCurrentScreen();
      } else {
        showToast('Ligação restabelecida ✓');
      }
    });

    window.addEventListener('offline', function () {
      syncOfflineBanner();
      showToast('Sem ligação — simuladores já abertos funcionam offline e sincronizam depois.');
    });
  }

  /* ==================== CATÁLOGO E ARRANQUE ==================== */

  async function loadCatalog() {
    const [coursesRes, timelineData] = await Promise.all([
      fetch('data/courses.json', { cache: 'no-store' }),
      fetch('data/timeline.json', { cache: 'no-store' })
        .then(function (r) { return r.ok ? r.json() : []; })
        .catch(function () { return []; }),
    ]);
    if (!coursesRes.ok) throw new Error(`HTTP ${coursesRes.status} ao carregar data/courses.json`);
    const courses = await coursesRes.json();
    if (!Array.isArray(courses)) throw new Error('data/courses.json deve ser um array JSON.');

    state.courses = courses;
    state.timeline = Array.isArray(timelineData) ? timelineData : [];

    const courseSimArrays = await Promise.all(
      courses.map(async function (course) {
        try {
          const res = await fetch(course.ficheiro, { cache: 'no-store' });
          if (!res.ok) return [];
          const sims = await res.json();
          if (!Array.isArray(sims)) return [];
          return sims.map(function (sim) {
            return Object.assign({}, sim, {
              courseId: course.id,
              courseSigla: course.sigla,
              courseColor: course.cor,
            });
          });
        } catch (e) {
          return [];
        }
      })
    );

    state.simulators = courseSimArrays.flat();
  }

  async function init() {
    applySidebarCollapsed(safeGet(SIDEBAR_COLLAPSED_KEY) === 'true');
    syncDesktopSplitRail();
    syncOfflineBanner();
    bindEvents();

    if (window.location.protocol === 'file:') {
      setScreen('course');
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
      try {
        const rawCached = safeGet('portal_cached_profile');
        const cachedProf = rawCached ? JSON.parse(rawCached) : null;
        if (cachedProf && cachedProf.id) {
          await enterAuthenticatedApp({ user: { id: cachedProf.id, user_metadata: cachedProf } }, { freshLogin: false });
          return;
        }
      } catch (e) {}
      setScreen('auth');
      showGateView('profiles');
      els.gateGlobalError.textContent = navigator.onLine === false
        ? 'Sem ligação à internet e sem sessão offline guardada neste dispositivo.'
        : 'Não foi possível carregar o SDK do Supabase.';
      els.gateGlobalError.classList.remove('hidden');
      return;
    }

    try {
      const session = await window.PortalDB.getSession();
      if (session && session.user) {
        await enterAuthenticatedApp(session, { freshLogin: false });
        return;
      }
    } catch (err) {
      console.warn('Sessão anterior inválida:', err.message);
    }

    setScreen('auth');
    showGateView('profiles');
    await renderNetflixProfiles();
  }

  init();
})();
