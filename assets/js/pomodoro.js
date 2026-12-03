(function () {
  'use strict';

  const STORAGE_KEY = 'portal_pomodoro_state';
  const PRESETS = {
    '25-5': { label: '25 / 5', focusSec: 25 * 60, breakSec: 5 * 60 },
    '50-10': { label: '50 / 10', focusSec: 50 * 60, breakSec: 10 * 60 },
  };

  const U = window.PortalUtils || {};
  const safeGet = U.safeGet || function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const safeSet = U.safeSet || function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };

  function todayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function defaultState() {
    return {
      preset: '25-5',
      phase: 'focus', // 'focus' | 'break'
      running: false,
      endAt: null,
      remainingSec: PRESETS['25-5'].focusSec,
      sessionsToday: 0,
      dayKey: todayKey(),
      sound: true,
    };
  }

  function loadState() {
    const base = defaultState();
    try {
      const raw = safeGet(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          Object.assign(base, parsed);
        }
      }
    } catch (e) {}
    if (!PRESETS[base.preset]) base.preset = '25-5';
    if (base.phase !== 'focus' && base.phase !== 'break') base.phase = 'focus';
    if (base.dayKey !== todayKey()) {
      base.dayKey = todayKey();
      base.sessionsToday = 0;
    }
    if (base.running && base.endAt) {
      const left = Math.ceil((base.endAt - Date.now()) / 1000);
      if (left <= 0) {
        base.running = false;
        base.endAt = null;
        base.remainingSec = getPhaseDuration(base.preset, base.phase);
      } else {
        base.remainingSec = left;
      }
    }
    return base;
  }

  function getPhaseDuration(presetId, phase) {
    const p = PRESETS[presetId] || PRESETS['25-5'];
    return phase === 'break' ? p.breakSec : p.focusSec;
  }

  function formatMmSs(totalSec) {
    const s = Math.max(0, Math.floor(Number(totalSec) || 0));
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function playGentleChime() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      [660, 880].forEach(function (freq, idx) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.16);
        gain.gain.setValueAtTime(0.0001, now + idx * 0.16);
        gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.16 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.16 + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.16);
        osc.stop(now + idx * 0.16 + 0.3);
      });
      setTimeout(function () { try { ctx.close(); } catch (e) {} }, 900);
    } catch (e) {}
  }

  let st = loadState();
  let popoverEl = null;
  let isOpen = false;
  let tickTimer = null;
  let opts = { showToast: null, onStateChange: null };

  function saveState() {
    safeSet(STORAGE_KEY, JSON.stringify(st));
  }

  function notifyChange() {
    syncTriggerButtons();
    if (typeof opts.onStateChange === 'function') {
      try {
        opts.onStateChange({
          running: st.running,
          phase: st.phase,
          isFocusing: Boolean(st.running && st.phase === 'focus'),
          remainingSec: st.remainingSec,
          sessionsToday: st.sessionsToday,
        });
      } catch (e) {}
    }
  }

  function ensureTimer() {
    if (st.running && !tickTimer) {
      tickTimer = setInterval(onTick, 500);
    } else if (!st.running && tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
  }

  function onTick() {
    if (!st.running || !st.endAt) {
      ensureTimer();
      return;
    }
    const left = Math.ceil((st.endAt - Date.now()) / 1000);
    if (left <= 0) {
      const wasFocus = st.phase === 'focus';
      if (wasFocus) {
        if (st.dayKey !== todayKey()) {
          st.dayKey = todayKey();
          st.sessionsToday = 0;
        }
        st.sessionsToday += 1;
      }
      st.phase = wasFocus ? 'break' : 'focus';
      st.running = false;
      st.endAt = null;
      st.remainingSec = getPhaseDuration(st.preset, st.phase);
      saveState();
      ensureTimer();
      if (st.sound) playGentleChime();
      if (typeof opts.showToast === 'function') {
        opts.showToast(
          wasFocus
            ? `🍅 Sessão de foco concluída! Hora de pausa (${Math.round(st.remainingSec / 60)} min).`
            : '⏱ Pausa terminada! Pronto para a próxima sessão de foco.'
        );
      }
      renderPopover();
      notifyChange();
      return;
    }
    if (left !== st.remainingSec) {
      st.remainingSec = left;
      syncTriggerButtons();
      if (isOpen && popoverEl) {
        const disp = popoverEl.querySelector('#pomo-time-display');
        const fill = popoverEl.querySelector('#pomo-progress-fill');
        if (disp) disp.textContent = formatMmSs(st.remainingSec);
        if (fill) {
          const total = getPhaseDuration(st.preset, st.phase);
          const pct = Math.min(100, Math.max(0, Math.round(((total - st.remainingSec) / total) * 100)));
          fill.style.width = `${pct}%`;
        }
      }
    }
  }

  function startPause() {
    if (st.running) {
      st.remainingSec = Math.max(1, Math.ceil(((st.endAt || Date.now()) - Date.now()) / 1000));
      st.running = false;
      st.endAt = null;
    } else {
      if (st.remainingSec <= 0) st.remainingSec = getPhaseDuration(st.preset, st.phase);
      st.running = true;
      st.endAt = Date.now() + st.remainingSec * 1000;
    }
    saveState();
    ensureTimer();
    renderPopover();
    notifyChange();
  }

  function resetCurrent() {
    st.running = false;
    st.endAt = null;
    st.remainingSec = getPhaseDuration(st.preset, st.phase);
    saveState();
    ensureTimer();
    renderPopover();
    notifyChange();
  }

  function skipPhase() {
    st.running = false;
    st.endAt = null;
    st.phase = st.phase === 'focus' ? 'break' : 'focus';
    st.remainingSec = getPhaseDuration(st.preset, st.phase);
    saveState();
    ensureTimer();
    renderPopover();
    notifyChange();
  }

  function setPreset(presetId) {
    if (!PRESETS[presetId] || st.preset === presetId) return;
    st.preset = presetId;
    st.running = false;
    st.endAt = null;
    st.phase = 'focus';
    st.remainingSec = PRESETS[presetId].focusSec;
    saveState();
    ensureTimer();
    renderPopover();
    notifyChange();
  }

  function syncTriggerButtons() {
    const label = st.running ? formatMmSs(st.remainingSec) : '';
    const isBreak = st.running && st.phase === 'break';
    const isFocus = st.running && st.phase === 'focus';

    [
      document.getElementById('hub-pomo-btn'),
      document.getElementById('sidebar-pomo-btn'),
      document.getElementById('mobile-pomo-btn'),
    ].forEach(function (btn) {
      if (!btn) return;
      btn.classList.toggle('is-pomo-running', isFocus);
      btn.classList.toggle('is-pomo-break', isBreak);
      const timeEl = btn.querySelector('.pomo-btn-time');
      if (timeEl) {
        timeEl.textContent = label;
        timeEl.classList.toggle('hidden', !label);
      }
      btn.title = st.running
        ? `Pomodoro (${st.phase === 'focus' ? 'Foco' : 'Pausa'}): ${label}`
        : 'Temporizador Pomodoro (25/5 ou 50/10)';
    });
  }

  function ensurePopoverMounted() {
    if (popoverEl) return;
    popoverEl = document.createElement('aside');
    popoverEl.id = 'pomo-popover';
    popoverEl.className = 'pomo-popover hidden';
    popoverEl.setAttribute('aria-label', 'Temporizador Pomodoro');
    document.body.appendChild(popoverEl);

    document.addEventListener('click', function (e) {
      if (!isOpen) return;
      const tgt = e.target && e.target.nodeType === 1 ? e.target : (e.target && e.target.parentElement);
      if (!tgt) return;
      if (
        tgt.closest('#pomo-popover') ||
        tgt.closest('#hub-pomo-btn') ||
        tgt.closest('#sidebar-pomo-btn') ||
        tgt.closest('#mobile-pomo-btn')
      ) {
        return;
      }
      close();
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && isOpen) close();
    });
  }

  function renderPopover() {
    if (!popoverEl) return;
    popoverEl.classList.toggle('hidden', !isOpen);
    if (!isOpen) return;

    const total = getPhaseDuration(st.preset, st.phase);
    const pct = Math.min(100, Math.max(0, Math.round(((total - st.remainingSec) / total) * 100)));
    const phaseLabel = st.phase === 'focus' ? 'Foco' : 'Pausa';

    popoverEl.innerHTML = `
      <div class="pomo-head">
        <div class="pomo-head-title">
          <span>🍅</span>
          <strong>Pomodoro</strong>
          <span class="pomo-phase-pill ${st.phase === 'break' ? 'is-break' : ''}">${phaseLabel}</span>
        </div>
        <div class="pomo-head-actions">
          <button type="button" id="pomo-sound-btn" class="icon-btn icon-btn-subtle notif-icon-sm" title="${st.sound ? 'Som ligado' : 'Som desligado'}" aria-label="Alternar som">${st.sound ? '🔔' : '🔕'}</button>
          <button type="button" id="pomo-close-btn" class="icon-btn icon-btn-subtle notif-icon-sm" title="Fechar" aria-label="Fechar">✕</button>
        </div>
      </div>

      <div class="pomo-presets" role="group" aria-label="Modo Pomodoro">
        <button type="button" class="comm-pill ${st.preset === '25-5' ? 'active' : ''}" data-pomo-preset="25-5">25 / 5</button>
        <button type="button" class="comm-pill ${st.preset === '50-10' ? 'active' : ''}" data-pomo-preset="50-10">50 / 10</button>
        <span class="pomo-sessions-count" title="Sessões de foco concluídas hoje">✓ ${st.sessionsToday} hoje</span>
      </div>

      <div class="pomo-clock">
        <div id="pomo-time-display" class="pomo-time">${formatMmSs(st.remainingSec)}</div>
        <div class="progress-track progress-track-xs">
          <div id="pomo-progress-fill" class="progress-fill ${st.phase === 'break' ? 'perf-good' : 'perf-medium'}" style="width:${pct}%;"></div>
        </div>
      </div>

      <div class="pomo-controls">
        <button type="button" id="pomo-start-btn" class="btn btn-primary btn-sm">${st.running ? 'Pausar' : 'Iniciar'}</button>
        <button type="button" id="pomo-reset-btn" class="btn btn-outline btn-sm">Reiniciar</button>
        <button type="button" id="pomo-skip-btn" class="btn btn-ghost btn-sm" title="Alternar entre Foco e Pausa">Saltar</button>
      </div>
    `;

    popoverEl.onclick = function (e) {
      e.stopPropagation();
      if (e.target.closest('#pomo-close-btn')) { close(); return; }
      if (e.target.closest('#pomo-sound-btn')) {
        st.sound = !st.sound;
        saveState();
        renderPopover();
        return;
      }
      const presetBtn = e.target.closest('[data-pomo-preset]');
      if (presetBtn) {
        setPreset(presetBtn.getAttribute('data-pomo-preset'));
        return;
      }
      if (e.target.closest('#pomo-start-btn')) { startPause(); return; }
      if (e.target.closest('#pomo-reset-btn')) { resetCurrent(); return; }
      if (e.target.closest('#pomo-skip-btn')) { skipPhase(); return; }
    };
  }

  function toggle() {
    ensurePopoverMounted();
    isOpen = !isOpen;
    renderPopover();
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    renderPopover();
  }

  function init(config) {
    opts = Object.assign({}, opts, config || {});
    st = loadState();
    ensurePopoverMounted();
    ensureTimer();
    syncTriggerButtons();
  }

  function isFocusing() {
    return Boolean(st.running && st.phase === 'focus');
  }

  window.PortalPomodoro = {
    init,
    toggle,
    close,
    isFocusing,
    syncTriggerButtons,
  };
})();
