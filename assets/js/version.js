(function () {
  'use strict';

  // Fonte única de verdade da versão do LTDIA Hub
  const VERSION = 'v1.10';
  window.PORTAL_VERSION = VERSION;

  function mountBadge() {
    if (document.getElementById('portal-version-badge')) return;
    const badge = document.createElement('div');
    badge.id = 'portal-version-badge';
    badge.className = 'version-badge';
    badge.textContent = VERSION;
    badge.title = 'LTDIA Hub ' + VERSION + ' (Ctrl+Shift+R para forçar atualização)';
    badge.setAttribute('aria-label', 'Versão ' + VERSION);

    // Fallback inline para páginas que não carregam style.css (simulador.html e material.html)
    if (!document.querySelector('link[href*="style.css"]')) {
      Object.assign(badge.style, {
        position: 'fixed',
        right: '12px',
        bottom: '10px',
        zIndex: '55',
        padding: '2px 8px',
        borderRadius: '999px',
        fontSize: '11px',
        fontWeight: '600',
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        letterSpacing: '0.03em',
        background: 'rgba(17, 20, 31, 0.72)',
        color: 'rgba(243, 245, 252, 0.72)',
        border: '1px solid rgba(148, 163, 184, 0.25)',
        backdropFilter: 'blur(6px)',
        pointerEvents: 'none',
        userSelect: 'none',
      });
    }

    document.body.appendChild(badge);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountBadge);
  } else {
    mountBadge();
  }
})();
