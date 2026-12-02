(function () {
  'use strict';

  const THEME_COLORS = {
    dark: '#090b13',
    amoled: '#000000',
    nord: '#1e232e',
    dracula: '#282a36',
    forest: '#13211b',
    espresso: '#241c17',
    light: '#e3eaf6',
    sepia: '#ebe2d0',
    mint: '#dfeee7',
  };

  let deferredPrompt = null;
  const listeners = new Set();

  function isStandalone() {
    try {
      return Boolean(
        (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
        window.navigator.standalone === true
      );
    } catch (e) {
      return false;
    }
  }

  function isIOS() {
    try {
      const ua = window.navigator.userAgent || '';
      return /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    } catch (e) {
      return false;
    }
  }

  function isTouchDevice() {
    try {
      return Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    } catch (e) {
      return false;
    }
  }

  function canInstall() {
    return Boolean(deferredPrompt && !isStandalone());
  }

  function notify() {
    const state = {
      standalone: isStandalone(),
      canInstall: canInstall(),
      ios: isIOS(),
    };
    listeners.forEach(function (fn) {
      try { fn(state); } catch (e) {}
    });
    updateInstallButtons(state);
  }

  function updateInstallButtons(state) {
    const show = Boolean(state.canInstall);
    const hubBtn = document.getElementById('hub-install-btn');
    const sideBtn = document.getElementById('sidebar-install-btn');
    if (hubBtn) hubBtn.classList.toggle('hidden', !show);
    if (sideBtn) sideBtn.classList.toggle('hidden', !show);
  }

  function syncThemeColor(themeId) {
    try {
      const active = themeId || document.documentElement.getAttribute('data-theme') || (document.documentElement.classList.contains('dark-mode') ? 'dark' : 'light');
      const color = THEME_COLORS[active] || THEME_COLORS.dark;
      let meta = document.querySelector('meta[name="theme-color"]');
      if (!meta) {
        meta = document.createElement('meta');
        meta.name = 'theme-color';
        document.head.appendChild(meta);
      }
      meta.setAttribute('content', color);
    } catch (e) {}
  }

  async function promptInstall() {
    if (!deferredPrompt) return { outcome: 'unavailable' };
    const ev = deferredPrompt;
    deferredPrompt = null;
    notify();
    try {
      ev.prompt();
      const choice = await ev.userChoice;
      return choice || { outcome: 'dismissed' };
    } catch (e) {
      return { outcome: 'error' };
    }
  }

  function onStateChange(fn) {
    if (typeof fn === 'function') listeners.add(fn);
    return function () { listeners.delete(fn); };
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    notify();
  });

  window.addEventListener('appinstalled', function () {
    deferredPrompt = null;
    notify();
  });

  if (window.location.protocol !== 'file:' && 'serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(function (err) {
        console.warn('Service Worker indisponível:', err && err.message ? err.message : err);
      });
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    syncThemeColor();
    document.body.classList.toggle('is-standalone-pwa', isStandalone());
    notify();
  });

  window.PortalPWA = {
    THEME_COLORS,
    isStandalone,
    isIOS,
    isTouchDevice,
    canInstall,
    promptInstall,
    syncThemeColor,
    onStateChange,
  };
})();
