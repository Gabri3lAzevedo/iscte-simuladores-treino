(function () {
  'use strict';

  const PREFS_KEY = 'portal_prefs';
  const DARK_KEY = 'moodle_sim_dark_mode';

  const THEMES = [
    { id: 'dark', label: 'Escuro', desc: 'Ardósia padrão', isDark: true, swatches: ['#090b13', '#11141f', '#2563eb'] },
    { id: 'amoled', label: 'Meia-Noite', desc: 'Preto OLED puro', isDark: true, swatches: ['#000000', '#0c0d12', '#3b82f6'] },
    { id: 'nord', label: 'Nord', desc: 'Azul ártico suave', isDark: true, swatches: ['#1e232e', '#252b38', '#88c0d0'] },
    { id: 'dracula', label: 'Drácula', desc: 'Roxo clássico', isDark: true, swatches: ['#282a36', '#343746', '#bd93f9'] },
    { id: 'forest', label: 'Floresta', desc: 'Verde musgo', isDark: true, swatches: ['#13211b', '#1b2e26', '#34d399'] },
    { id: 'espresso', label: 'Café', desc: 'Espresso quente', isDark: true, swatches: ['#241c17', '#2f251f', '#f59e0b'] },
    { id: 'light', label: 'Claro Suave', desc: 'Ardósia anti-brilho', isDark: false, swatches: ['#e3eaf6', '#f0f4fb', '#2563eb'] },
    { id: 'sepia', label: 'Sépia / Papel', desc: 'Papel quente', isDark: false, swatches: ['#ebe2d0', '#f6efe0', '#b45309'] },
    { id: 'mint', label: 'Menta', desc: 'Claro verde suave', isDark: false, swatches: ['#dfeee7', '#eef7f2', '#0d9488'] },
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
    // Aspeto
    theme: 'dark',
    lastDarkTheme: 'dark',
    lastLightTheme: 'light',
    accent: 'blue',            // preset id ou 'custom'
    customAccent: '#2563eb',   // hex livre quando accent === 'custom'
    fontScale: 'normal',       // 'small' | 'normal' | 'large'
    fontFamily: 'system',      // 'system' | 'serif' | 'mono'
    contentWidth: 'normal',    // 'normal' | 'wide' | 'full'
    radius: 'normal',          // 'sharp' | 'normal' | 'round'
    reduceMotion: false,

    // Estudo e Listas
    density: 'comfortable',    // 'comfortable' | 'compact'
    defaultOrder: 'desc',      // 'desc' (mais recente) | 'asc' (mais antigo)
    accordionMode: 'first',    // 'first' | 'all' | 'none'
    defaultSection: 'auto',    // 'auto' | 'powerpoint' | 'resumos' | 'testes' | 'exame'
    showContinueBanner: true,
    showKpis: true,
    showGrade20: true,
    openSimNewTab: false,
  };

  let activeTab = 'appearance'; // 'appearance' | 'study' | 'system'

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

  function hexToRgb(hex) {
    const clean = String(hex || '').replace('#', '').trim();
    if (!/^[0-9a-f]{6}$/i.test(clean)) return { r: 37, g: 99, b: 235 };
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16),
    };
  }

  function mixHex(hex, targetRgb, weight) {
    const c = hexToRgb(hex);
    const w = Math.max(0, Math.min(1, weight));
    const r = Math.round(c.r * (1 - w) + targetRgb.r * w);
    const g = Math.round(c.g * (1 - w) + targetRgb.g * w);
    const b = Math.round(c.b * (1 - w) + targetRgb.b * w);
    return '#' + [r, g, b].map(function (v) { return v.toString(16).padStart(2, '0'); }).join('');
  }

  function applyCustomAccentVars(root, hex, isDark) {
    const validHex = /^#[0-9a-f]{6}$/i.test(hex || '') ? hex : '#2563eb';
    const rgb = hexToRgb(validHex);
    const hover = isDark
      ? mixHex(validHex, { r: 255, g: 255, b: 255 }, 0.14)
      : mixHex(validHex, { r: 0, g: 0, b: 0 }, 0.14);
    const text = isDark
      ? mixHex(validHex, { r: 255, g: 255, b: 255 }, 0.42)
      : mixHex(validHex, { r: 0, g: 0, b: 0 }, 0.18);
    const soft = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${isDark ? '0.16' : '0.13'})`;

    root.style.setProperty('--accent', validHex);
    root.style.setProperty('--accent-hover', hover);
    root.style.setProperty('--accent-text', text);
    root.style.setProperty('--accent-soft', soft);
  }

  function clearCustomAccentVars(root) {
    root.style.removeProperty('--accent');
    root.style.removeProperty('--accent-hover');
    root.style.removeProperty('--accent-text');
    root.style.removeProperty('--accent-soft');
  }

  let _cachedPrefs = null;
  let _cachedDarkFlag = null;

  function invalidateCache() {
    _cachedPrefs = null;
    _cachedDarkFlag = null;
  }

  function loadPrefs() {
    const darkFlag = safeGet(DARK_KEY);
    if (_cachedPrefs && _cachedDarkFlag === darkFlag) {
      return _cachedPrefs;
    }
    let saved = {};
    try {
      const raw = safeGet(PREFS_KEY);
      if (raw) saved = JSON.parse(raw) || {};
    } catch (e) {
      saved = {};
    }
    const prefs = Object.assign({}, DEFAULT_PREFS, saved);

    // Sincronizar com moodle_sim_dark_mode se tiver mudado dentro de um simulador
    const meta = getThemeMeta(prefs.theme);
    if (darkFlag === 'false' && meta.isDark) {
      prefs.theme = getThemeMeta(prefs.lastLightTheme).isDark ? 'light' : prefs.lastLightTheme;
    } else if (darkFlag === 'true' && !meta.isDark) {
      prefs.theme = getThemeMeta(prefs.lastDarkTheme).isDark ? prefs.lastDarkTheme : 'dark';
    }
    _cachedPrefs = prefs;
    _cachedDarkFlag = darkFlag;
    return prefs;
  }

  function savePrefs(prefs) {
    safeSet(PREFS_KEY, JSON.stringify(prefs));
    _cachedPrefs = Object.assign({}, DEFAULT_PREFS, prefs);
    _cachedDarkFlag = safeGet(DARK_KEY);
  }

  function applyPrefs(prefs) {
    const p = prefs || loadPrefs();
    const themeMeta = getThemeMeta(p.theme);
    const root = document.documentElement;

    root.classList.toggle('dark-mode', themeMeta.isDark);
    root.setAttribute('data-theme', themeMeta.id);

    if (p.accent === 'custom') {
      root.setAttribute('data-accent', 'custom');
      applyCustomAccentVars(root, p.customAccent, themeMeta.isDark);
    } else {
      const accentMeta = getAccentMeta(p.accent);
      clearCustomAccentVars(root);
      root.setAttribute('data-accent', accentMeta.id);
    }

    root.setAttribute('data-density', p.density === 'compact' ? 'compact' : 'comfortable');
    root.setAttribute('data-font-scale', p.fontScale || 'normal');
    root.setAttribute('data-font-family', p.fontFamily || 'system');
    root.setAttribute('data-width', p.contentWidth || 'normal');
    root.setAttribute('data-radius', p.radius || 'normal');
    root.setAttribute('data-motion', p.reduceMotion ? 'reduced' : 'normal');

    safeSet(DARK_KEY, themeMeta.isDark ? 'true' : 'false');
    if (window.PortalPWA) window.PortalPWA.syncThemeColor(themeMeta.id);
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

  function resetPrefs(onApplied) {
    const next = Object.assign({}, DEFAULT_PREFS);
    savePrefs(next);
    applyPrefs(next);
    if (typeof onApplied === 'function') onApplied(next, true);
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

  function buildSeg(label, key, value, options) {
    return `
      <div class="prefs-section">
        <h4 class="prefs-title">${escapeHtml(label)}</h4>
        <div class="seg-control seg-cols-${options.length}">
          ${options.map(function (opt) {
            return `<button type="button" class="seg-btn ${value === opt.id ? 'active' : ''}" data-pref-key="${key}" data-pref-val="${opt.id}">${escapeHtml(opt.label)}</button>`;
          }).join('')}
        </div>
      </div>
    `;
  }

  function buildToggleRow(key, title, desc, checked) {
    return `
      <label class="pref-toggle-row">
        <span class="pref-toggle-copy">
          <strong>${escapeHtml(title)}</strong>
          <small>${escapeHtml(desc)}</small>
        </span>
        <span class="pref-switch">
          <input type="checkbox" data-pref-toggle="${key}" ${checked ? 'checked' : ''}>
          <span class="pref-switch-track" aria-hidden="true"></span>
        </span>
      </label>
    `;
  }

  function renderPrefsModal(container, onChange, actions) {
    // actions (opcional): { onExport, onImport, onToggleSidebarDefault, getSidebarCollapsed }
    const prefs = loadPrefs();
    const act = actions || {};
    const customColorVal = /^#[0-9a-f]{6}$/i.test(prefs.customAccent || '') ? prefs.customAccent : '#2563eb';
    const sidebarCollapsed = typeof act.getSidebarCollapsed === 'function' ? Boolean(act.getSidebarCollapsed()) : false;

    let bodyHtml = '';

    if (activeTab === 'appearance') {
      bodyHtml = `
        <div class="prefs-section">
          <h4 class="prefs-title">Tema visual</h4>
          <div class="theme-cards-grid">
            ${THEMES.map(function (t) {
              const active = prefs.theme === t.id;
              return `
                <button type="button" class="theme-card ${active ? 'active' : ''}" data-pref-key="theme" data-pref-val="${t.id}">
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
                <button type="button" class="accent-pill ${active ? 'active' : ''}" data-pref-key="accent" data-pref-val="${a.id}">
                  <span class="accent-dot" style="background:${a.color};"></span>
                  <span>${escapeHtml(a.label)}</span>
                </button>
              `;
            }).join('')}
            <label class="accent-pill accent-pill-custom ${prefs.accent === 'custom' ? 'active' : ''}" title="Escolher qualquer cor personalizada">
              <input id="pref-custom-accent" type="color" value="${escapeHtml(customColorVal)}" aria-label="Cor de destaque personalizada">
              <span>Livre (${escapeHtml(customColorVal.toUpperCase())})</span>
            </label>
          </div>
        </div>

        <div class="prefs-grid-2">
          ${buildSeg('Tamanho do texto', 'fontScale', prefs.fontScale, [
            { id: 'small', label: 'Pequeno' },
            { id: 'normal', label: 'Normal' },
            { id: 'large', label: 'Grande' },
          ])}
          ${buildSeg('Tipo de letra', 'fontFamily', prefs.fontFamily, [
            { id: 'system', label: 'Sistema' },
            { id: 'serif', label: 'Leitura' },
            { id: 'mono', label: 'Mono' },
          ])}
        </div>

        <div class="prefs-grid-2">
          ${buildSeg('Largura do conteúdo', 'contentWidth', prefs.contentWidth, [
            { id: 'normal', label: 'Normal' },
            { id: 'wide', label: 'Larga' },
            { id: 'full', label: 'Total' },
          ])}
          ${buildSeg('Cantos dos cartões', 'radius', prefs.radius, [
            { id: 'sharp', label: 'Nítidos' },
            { id: 'normal', label: 'Padrão' },
            { id: 'round', label: 'Suaves' },
          ])}
        </div>

        <div class="prefs-toggles">
          ${buildToggleRow('reduceMotion', 'Reduzir animações', 'Desativa transições e efeitos de entrada para navegação instantânea.', prefs.reduceMotion)}
        </div>
      `;
    } else if (activeTab === 'study') {
      bodyHtml = `
        <div class="prefs-grid-2">
          ${buildSeg('Densidade das listas', 'density', prefs.density, [
            { id: 'comfortable', label: 'Confortável' },
            { id: 'compact', label: 'Compacta' },
          ])}
          ${buildSeg('Ordem padrão das listas', 'defaultOrder', prefs.defaultOrder, [
            { id: 'desc', label: 'Recente' },
            { id: 'asc', label: 'Antigo' },
          ])}
        </div>

        ${buildSeg('Grupos e testes (acordeões)', 'accordionMode', prefs.accordionMode, [
          { id: 'first', label: 'Só o 1.º aberto' },
          { id: 'all', label: 'Abrir todos' },
          { id: 'none', label: 'Todos fechados' },
        ])}

        <div class="prefs-section">
          <h4 class="prefs-title">Secção inicial ao abrir uma cadeira</h4>
          <select id="pref-default-section" class="control-select">
            <option value="auto" ${prefs.defaultSection === 'auto' ? 'selected' : ''}>Automática (prioriza secção com conteúdos)</option>
            <option value="powerpoint" ${prefs.defaultSection === 'powerpoint' ? 'selected' : ''}>PowerPoint</option>
            <option value="resumos" ${prefs.defaultSection === 'resumos' ? 'selected' : ''}>Resumos</option>
            <option value="testes" ${prefs.defaultSection === 'testes' ? 'selected' : ''}>Testes de Treino</option>
            <option value="exame" ${prefs.defaultSection === 'exame' ? 'selected' : ''}>Exame Final de Treino</option>
          </select>
        </div>

        <div class="prefs-toggles">
          ${buildToggleRow('showKpis', 'Mostrar cartões de desempenho (KPIs)', 'Exibe Tentativas, Média e Fixados no topo da secção.', prefs.showKpis)}
          ${buildToggleRow('showContinueBanner', 'Mostrar banner "Continuar último simulador"', 'Atalho rápido para retomar o último simulador aberto na cadeira.', prefs.showContinueBanner)}
          ${buildToggleRow('showGrade20', 'Mostrar nota convertida para 0–20', 'Exibe a equivalência (ex.: 16,4/20) ao lado das percentagens.', prefs.showGrade20)}
          ${buildToggleRow('openSimNewTab', 'Abrir simuladores num novo separador', 'Ideal para setups com 2 monitores ou para manter o portal aberto.', prefs.openSimNewTab)}
          ${typeof act.onToggleSidebarDefault === 'function'
            ? buildToggleRow('__sidebarCollapsed', 'Barra lateral recolhida (modo carril)', 'Mantém a barra lateral compacta em desktop para maximizar a área útil.', sidebarCollapsed)
            : ''}
        </div>
      `;
    } else {
      let localKeysCount = 0;
      try { localKeysCount = localStorage.length; } catch (e) {}
      const themeMeta = getThemeMeta(prefs.theme);

      bodyHtml = `
        <div class="prefs-system-card">
          <div class="prefs-system-meta">
            <span>Tema ativo: <strong>${escapeHtml(themeMeta.label)}</strong></span>
            <span>Destaque: <strong>${prefs.accent === 'custom' ? escapeHtml(customColorVal.toUpperCase()) : escapeHtml(getAccentMeta(prefs.accent).label)}</strong></span>
            <span>Chaves em cache local: <strong>${localKeysCount}</strong></span>
          </div>
          <p class="field-hint">As configurações são guardadas neste dispositivo e sincronizam automaticamente o modo claro/escuro com os simuladores.</p>
        </div>

        ${(typeof act.onExport === 'function' || typeof act.onImport === 'function') ? `
          <div class="prefs-section">
            <h4 class="prefs-title">Cópia de segurança do progresso</h4>
            <div class="prefs-actions-row">
              ${typeof act.onExport === 'function' ? '<button type="button" id="pref-export-btn" class="btn btn-outline btn-sm">Exportar progresso (.json)</button>' : ''}
              ${typeof act.onImport === 'function' ? '<button type="button" id="pref-import-btn" class="btn btn-outline btn-sm">Importar progresso (.json)</button>' : ''}
            </div>
          </div>
        ` : ''}

        <div class="prefs-section">
          <h4 class="prefs-title">Aplicação (Telemóvel / PC)</h4>
          ${window.PortalPWA && window.PortalPWA.isStandalone() ? `
            <p class="field-hint">✓ A correr como aplicação instalada no dispositivo.</p>
          ` : window.PortalPWA && window.PortalPWA.canInstall() ? `
            <p class="field-hint">Instala o LTDIA Hub no ecrã inicial para abrir em ecrã inteiro, sem barra do browser.</p>
            <div class="prefs-actions-row">
              <button type="button" id="pref-install-app-btn" class="btn btn-primary btn-sm">⬇ Instalar LTDIA Hub</button>
            </div>
          ` : window.PortalPWA && window.PortalPWA.isIOS() ? `
            <p class="field-hint">No iPhone/iPad (Safari), toca em <strong>Partilhar</strong> e escolhe <strong>"Adicionar ao ecrã principal"</strong>.</p>
          ` : `
            <p class="field-hint">No menu do browser (⋮), escolhe <strong>"Instalar aplicação"</strong> / <strong>"Adicionar ao ecrã inicial"</strong> para abrir em modo app.</p>
          `}
        </div>

        <div class="prefs-section">
          <h4 class="prefs-title">Reposição</h4>
          <div class="prefs-actions-row">
            <button type="button" id="pref-reset-btn" class="btn btn-outline btn-sm">Repor configurações padrão</button>
          </div>
        </div>

        ${typeof act.onDeleteMyProfile === 'function' ? `
          <div class="prefs-section">
            <h4 class="prefs-title">Conta</h4>
            <p class="field-hint">Elimina permanentemente o teu perfil e histórico pessoal de tentativas. Materiais já partilhados com a turma mantêm-se disponíveis.</p>
            <div class="prefs-actions-row">
              <button type="button" id="pref-delete-account-btn" class="btn btn-danger-outline btn-sm">Eliminar o meu perfil</button>
            </div>
          </div>
        ` : ''}
      `;
    }

    container.innerHTML = `
      <div class="prefs-tabs" role="tablist" aria-label="Categorias de configurações">
        <button type="button" role="tab" class="prefs-tab-btn ${activeTab === 'appearance' ? 'active' : ''}" data-pref-tab="appearance" aria-selected="${activeTab === 'appearance'}">Aspeto</button>
        <button type="button" role="tab" class="prefs-tab-btn ${activeTab === 'study' ? 'active' : ''}" data-pref-tab="study" aria-selected="${activeTab === 'study'}">Estudo e Listas</button>
        <button type="button" role="tab" class="prefs-tab-btn ${activeTab === 'system' ? 'active' : ''}" data-pref-tab="system" aria-selected="${activeTab === 'system'}">Dados e Sistema</button>
      </div>
      <div class="prefs-panel-body">${bodyHtml}</div>
    `;

    container.onclick = function (e) {
      const tabBtn = e.target.closest('[data-pref-tab]');
      if (tabBtn) {
        activeTab = tabBtn.getAttribute('data-pref-tab');
        renderPrefsModal(container, onChange, actions);
        return;
      }

      const segBtn = e.target.closest('[data-pref-key]');
      if (segBtn) {
        const key = segBtn.getAttribute('data-pref-key');
        const val = segBtn.getAttribute('data-pref-val');
        const patch = {};
        patch[key] = val;
        updatePrefs(patch, onChange);
        renderPrefsModal(container, onChange, actions);
        return;
      }

      if (e.target.closest('#pref-export-btn') && typeof act.onExport === 'function') {
        act.onExport();
        return;
      }

      if (e.target.closest('#pref-import-btn') && typeof act.onImport === 'function') {
        act.onImport();
        return;
      }

      if (e.target.closest('#pref-reset-btn')) {
        if (!window.confirm('Repor todas as preferências visuais e de listas para os valores originais?')) return;
        resetPrefs(onChange);
        renderPrefsModal(container, onChange, actions);
        return;
      }

      if (e.target.closest('#pref-install-app-btn') && window.PortalPWA) {
        window.PortalPWA.promptInstall().then(function () {
          renderPrefsModal(container, onChange, actions);
        });
        return;
      }

      if (e.target.closest('#pref-delete-account-btn') && typeof act.onDeleteMyProfile === 'function') {
        act.onDeleteMyProfile();
      }
    };

    container.onchange = function (e) {
      const toggle = e.target.closest('[data-pref-toggle]');
      if (toggle) {
        const key = toggle.getAttribute('data-pref-toggle');
        if (key === '__sidebarCollapsed' && typeof act.onToggleSidebarDefault === 'function') {
          act.onToggleSidebarDefault(toggle.checked);
          return;
        }
        const patch = {};
        patch[key] = toggle.checked;
        updatePrefs(patch, onChange);
        return;
      }

      if (e.target && e.target.id === 'pref-default-section') {
        updatePrefs({ defaultSection: e.target.value }, onChange);
      }
    };

    const customColorInput = container.querySelector('#pref-custom-accent');
    if (customColorInput) {
      customColorInput.addEventListener('input', function (e) {
        const hex = e.target.value;
        updatePrefs({ accent: 'custom', customAccent: hex }, onChange);
        const labelSpan = customColorInput.parentElement && customColorInput.parentElement.querySelector('span');
        if (labelSpan) labelSpan.textContent = `Livre (${hex.toUpperCase()})`;
        container.querySelectorAll('.accent-pill').forEach(function (p) {
          p.classList.toggle('active', p.classList.contains('accent-pill-custom'));
        });
      });
    }
  }

  window.addEventListener('storage', function (e) {
    if (e.key === PREFS_KEY || e.key === DARK_KEY) invalidateCache();
  });

  applyPrefs(loadPrefs());

  window.PortalPrefs = {
    THEMES,
    ACCENTS,
    DEFAULT_PREFS,
    loadPrefs,
    invalidateCache,
    applyPrefs,
    updatePrefs,
    resetPrefs,
    toggleDarkLight,
    renderPrefsModal,
  };
})();
