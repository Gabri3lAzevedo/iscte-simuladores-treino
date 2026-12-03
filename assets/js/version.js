(function () {
  'use strict';

  // Fonte única de verdade da versão do LTDIA Hub
  const VERSION = 'v3.1.1';
  window.PORTAL_VERSION = VERSION;

  function createChip(extraClass) {
    const el = document.createElement('span');
    el.className = 'version-chip' + (extraClass ? ' ' + extraClass : '');
    el.textContent = VERSION;
    el.title = 'LTDIA Hub ' + VERSION + ' (Ctrl+Shift+R para forçar atualização)';
    el.setAttribute('aria-label', 'Versão ' + VERSION);
    return el;
  }

  function mountInlineVersions() {
    // 1. Ecrã de Perfis (Auth Gate): "ISCTE-Sintra · v2.2"
    const authSub = document.querySelector('.auth-brand-sub');
    if (authSub && !authSub.querySelector('.version-chip')) {
      authSub.appendChild(document.createTextNode(' · '));
      authSub.appendChild(createChip('version-chip-subtle'));
    }

    // 2. Hub de Cadeiras (.hub-topbar .brand)
    const hubBrand = document.querySelector('.hub-topbar .brand');
    if (hubBrand && !hubBrand.querySelector('.version-chip')) {
      hubBrand.appendChild(createChip());
    }

    // 3. Sidebar Desktop (.sidebar-header .brand)
    const sideBrand = document.querySelector('.sidebar-header .brand');
    if (sideBrand && !sideBrand.querySelector('.version-chip')) {
      sideBrand.appendChild(createChip('version-chip-sidebar'));
    }

    // 4. Barra Superior Mobile da Cadeira (.mobile-topbar, após o pill da cadeira)
    const mobileCoursePill = document.getElementById('mobile-course-pill');
    if (mobileCoursePill && mobileCoursePill.parentElement && !mobileCoursePill.parentElement.querySelector('.version-chip')) {
      mobileCoursePill.insertAdjacentElement('afterend', createChip('version-chip-mobile'));
    }

    // 5. Cabeçalho da Moderação (.admin-heading .view-title)
    const adminTitle = document.querySelector('.admin-heading .view-title');
    if (adminTitle && !adminTitle.querySelector('.version-chip')) {
      adminTitle.appendChild(document.createTextNode(' '));
      adminTitle.appendChild(createChip());
    }

    // 6. Páginas autónomas (simulador.html e material.html): inline na barra superior .top-left
    if (!document.querySelector('link[href*="style.css"]')) {
      const topLeft = document.querySelector('.top-bar .top-left');
      if (topLeft && !topLeft.querySelector('.version-chip')) {
        const chip = createChip();
        Object.assign(chip.style, {
          display: 'inline-flex',
          alignItems: 'center',
          padding: '2px 7px',
          borderRadius: '999px',
          fontSize: '11px',
          fontWeight: '600',
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
          letterSpacing: '0.02em',
          background: 'var(--bar-btn-bg, rgba(148, 163, 184, 0.16))',
          color: 'var(--bar-muted, #94a3b8)',
          border: '1px solid var(--bar-border, rgba(148, 163, 184, 0.25))',
          flexShrink: '0',
          userSelect: 'none',
        });
        const backBtn = topLeft.querySelector('#back-btn');
        if (backBtn) backBtn.insertAdjacentElement('afterend', chip);
        else topLeft.appendChild(chip);
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountInlineVersions);
  } else {
    mountInlineVersions();
  }
})();
