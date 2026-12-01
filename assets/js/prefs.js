(function () {
  'use strict';

  const PREFS_KEY = 'portal_prefs';
  const DARK_KEY = 'moodle_sim_dark_mode';

  const THEMES = [
    { id: 'dark', label: 'Escuro', desc: 'Ardósia profunda (padrão)', isDark: true, swatches: ['#090b13', '#11141f', '#2563eb'] },
    { id: 'amoled', label: 'Meia-Noite', desc: 'Preto OLED de alto contraste', isDark: true, swatches: ['#000000', '#0c0d12', '#3b82f6'] },
    { id: 'nord', label: 'Nord', desc: 'Azul-acinzentado descansado', isDark: true, swatches: ['#1e232e', '#252b38', '#5e81ac'] },
    { id: 'light', label: 'Claro Suave', desc: 'Tons ardósia anti-brilho', isDark: false, swatches: ['#e3eaf6', '#f0f4fb', '#2563eb'] },
    { id: 'sepia', label: 'Sépia / Papel', desc: 'Quente tipo papel, zero fadiga', isDark: false, swatches: ['#ebe2d0', '#f6efe0', '#b45309'] },
  ];

  const ACCENTS = [
    { id: 'blue', label: 'Azul ISCTE', color: '#2563eb' },
    { id: 'violet', label: 'Violeta', color: '#7c3aed' },
    { id: 'emerald', label: 'Esmeralda', color: '#16a34a' },
    { id: 'cyan', label: 'Ciano', color: '#0891b2' },
    { id: 'amber', label: 'Âmbar', color: '#d97706' },
    { id: 'rose', label: 'Rosa', color: '#db2777' },
  ];

  const DEFAULT_PREFS = {
    theme: 'dark',
    lastDarkTheme: 'dark',
    lastLightTheme: 'light',
    accent: 'blue',
    density: 'comfortable', // 'comfortable' | 'compact'
    defaultOrder: 'desc',   // 'desc' (mais recente) | 'asc' (mais antigo)
  };

  function safeGet(k) {
    try { return localStorage.getItem(k); } catch (e) { return null; }
  }

  function safeSet(k, v) {
    try { localStorage.setItem(k, v); } catch (e) {}
  }

  function getThemeMeta(id) {
    return THEMES.find(function (t) { return t.id === id; }) || THEMES[0];
  }

  function getAccentMeta(id) {
    return ACCENTS.find(function (a) { return a.id === id; }) || ACCENTS[0];
  }

  function loadPrefs() {
    let saved = {};
    try {
      const raw = safeGet(PREFS_KEY);
      if (raw) saved = JSON.parse(raw) || {};
    } catch (e) {
      saved = {};
    }
    const prefs = Object.assign({}, DEFAULT_PREFS, saved);

    // Sincronizar com moodle_sim_dark_mode se tiver mudado dentro de um simulador
    const darkFlag = safeGet(DARK_KEY);
    const meta = getThemeMeta(prefs.theme);
    if (darkFlag === 'false' && meta.isDark) {
      prefs.theme = getThemeMeta(prefs.lastLightTheme).isDark ? 'light' : prefs.lastLightTheme;
    } else if (darkFlag === 'true' && !meta.isDark) {
      prefs.theme = getThemeMeta(prefs.lastDarkTheme).isDark ? prefs.lastDarkTheme : 'dark';
    }
    return prefs;
  }

  function savePrefs(prefs) {
    safeSet(PREFS_KEY, JSON.stringify(prefs));
  }

  function applyPrefs(prefs) {
    const p = prefs || loadPrefs();
    const themeMeta = getThemeMeta(p.theme);
    const accentMeta = getAccentMeta(p.accent);
    const root = document.documentElement;

    root.classList.toggle('dark-mode', themeMeta.isDark);
    root.setAttribute('data-theme', themeMeta.id);
    root.setAttribute('data-accent', accentMeta.id);
    root.setAttribute('data-density', p.density === 'compact' ? 'compact' : 'comfortable');

    safeSet(DARK_KEY, themeMeta.isDark ? 'true' : 'false');
    return p;
  }

  function updatePrefs(patch, onApplied) {
    const current = loadPrefs();
    const next = Object.assign({}, current, patch);
    const meta = getThemeMeta(next.theme);
    if (meta.isDark) next.lastDarkTheme = meta.id;
    else next.lastLightTheme = meta.id;

    savePrefs(next);
    applyPrefs(next);
    if (typeof onApplied === 'function') onApplied(next, meta.isDark);
    return next;
  }

  function toggleDarkLight(onApplied) {
    const current = loadPrefs();
    const isCurrentlyDark = getThemeMeta(current.theme).isDark;
    const nextTheme = isCurrentlyDark
      ? (getThemeMeta(current.lastLightTheme).isDark ? 'light' : current.lastLightTheme)
      : (getThemeMeta(current.lastDarkTheme).isDark ? current.lastDarkTheme : 'dark');
    return updatePrefs({ theme: nextTheme }, onApplied);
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

  function renderPrefsModal(container, onChange) {
    const prefs = loadPrefs();

    container.innerHTML = `
      <div class="prefs-section">
        <h4 class="prefs-title">Tema visual</h4>
        <div class="theme-cards-grid">
          ${THEMES.map(function (t) {
            const active = prefs.theme === t.id;
            return `
              <button type="button" class="theme-card ${active ? 'active' : ''}" data-pref-theme="${t.id}">
                <span class="theme-swatches" aria-hidden="true">
                  <span style="background:${t.swatches[0]};"></span>
                  <span style="background:${t.swatches[1]};"></span>
                  <span style="background:${t.swatches[2]};"></span>
                </span>
                <strong>${escapeHtml(t.label)}</strong>
                <small>${escapeHtml(t.desc)}</small>
              </button>
            `;
          }).join('')}
        </div>
      </div>

      <div class="prefs-section">
        <h4 class="prefs-title">Cor de destaque</h4>
        <div class="accent-pills">
          ${ACCENTS.map(function (a) {
            const active = prefs.accent === a.id;
            return `
              <button type="button" class="accent-pill ${active ? 'active' : ''}" data-pref-accent="${a.id}">
                <span class="accent-dot" style="background:${a.color};"></span>
                <span>${escapeHtml(a.label)}</span>
              </button>
            `;
          }).join('')}
        </div>
      </div>

      <div class="prefs-grid-2">
        <div class="prefs-section">
          <h4 class="prefs-title">Densidade das listas</h4>
          <div class="seg-control">
            <button type="button" class="seg-btn ${prefs.density !== 'compact' ? 'active' : ''}" data-pref-density="comfortable">Confortável</button>
            <button type="button" class="seg-btn ${prefs.density === 'compact' ? 'active' : ''}" data-pref-density="compact">Compacta</button>
          </div>
        </div>

        <div class="prefs-section">
          <h4 class="prefs-title">Ordem padrão das listas</h4>
          <div class="seg-control">
            <button type="button" class="seg-btn ${prefs.defaultOrder !== 'asc' ? 'active' : ''}" data-pref-order="desc">Recente primeiro</button>
            <button type="button" class="seg-btn ${prefs.defaultOrder === 'asc' ? 'active' : ''}" data-pref-order="asc">Antigo primeiro</button>
          </div>
        </div>
      </div>
    `;

    container.onclick = function (e) {
      const themeBtn = e.target.closest('[data-pref-theme]');
      if (themeBtn) {
        updatePrefs({ theme: themeBtn.getAttribute('data-pref-theme') }, onChange);
        renderPrefsModal(container, onChange);
        return;
      }
      const accentBtn = e.target.closest('[data-pref-accent]');
      if (accentBtn) {
        updatePrefs({ accent: accentBtn.getAttribute('data-pref-accent') }, onChange);
        renderPrefsModal(container, onChange);
        return;
      }
      const densityBtn = e.target.closest('[data-pref-density]');
      if (densityBtn) {
        updatePrefs({ density: densityBtn.getAttribute('data-pref-density') }, onChange);
        renderPrefsModal(container, onChange);
        return;
      }
      const orderBtn = e.target.closest('[data-pref-order]');
      if (orderBtn) {
        updatePrefs({ defaultOrder: orderBtn.getAttribute('data-pref-order') }, onChange);
        renderPrefsModal(container, onChange);
      }
    };
  }

  applyPrefs(loadPrefs());

  window.PortalPrefs = {
    THEMES,
    ACCENTS,
    loadPrefs,
    applyPrefs,
    updatePrefs,
    toggleDarkLight,
    renderPrefsModal,
  };
})();
