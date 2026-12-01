(function () {
  'use strict';

  const SEEN_FEED_KEY = 'portal_last_seen_feed';
  const SEEN_CHAT_KEY = 'portal_last_seen_chat';
  const CHAT_STATE_KEY = 'portal_chat_dock_state'; // 'closed' | 'open' | 'minimized' | 'expanded'
  const POLL_MS = 5000;

  const state = {
    notifOpen: false,
    chatMode: 'closed', // 'closed' | 'open' | 'minimized' | 'expanded'
    feedFilter: 'all',
    feed: [],
    messages: [],
    lastFeedId: 0,
    lastMsgId: 0,
    unreadFeed: 0,
    unreadChat: 0,
    channel: null,
    pollTimer: null,
    ctx: null,
    sending: false,
    postingNotice: false,
    mounted: false,
  };

  let rootEl = null;
  let notifPopoverEl = null;
  let chatDockEl = null;
  let floatingNotifBtn = null;
  let floatingNotifBadge = null;

  function safeGet(k) {
    try { return localStorage.getItem(k); } catch (e) { return null; }
  }

  function safeSet(k, v) {
    try { localStorage.setItem(k, v); } catch (e) {}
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

  function linkifySafe(rawText) {
    const escaped = escapeHtml(rawText);
    return escaped
      .replace(/(https?:\/\/[^\s<]+)/gi, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>')
      .replace(/\n/g, '<br>');
  }

  function normName(raw) {
    return String(raw || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function formatRelativeTime(isoStr) {
    if (!isoStr) return '';
    try {
      const d = new Date(isoStr);
      const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
      if (diffSec < 45) return 'agora';
      if (diffSec < 3600) return `há ${Math.floor(diffSec / 60)} min`;
      if (diffSec < 86400) return `há ${Math.floor(diffSec / 3600)} h`;
      return d.toLocaleString('pt-PT', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch (e) {
      return '';
    }
  }

  function formatTimeHm(isoStr) {
    if (!isoStr) return '';
    try {
      return new Date(isoStr).toLocaleTimeString('pt-PT', {
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch (e) {
      return '';
    }
  }

  function formatDayLabel(isoStr) {
    if (!isoStr) return '';
    try {
      const d = new Date(isoStr);
      const now = new Date();
      const todayKey = now.toDateString();
      const yest = new Date(now);
      yest.setDate(now.getDate() - 1);
      if (d.toDateString() === todayKey) return 'Hoje';
      if (d.toDateString() === yest.toDateString()) return 'Ontem';
      return d.toLocaleDateString('pt-PT', {
        day: '2-digit',
        month: 'long',
        year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric',
      });
    } catch (e) {
      return '';
    }
  }

  function resolveProfile(authorName, userId) {
    const ctx = state.ctx || {};
    const current = ctx.currentProfile;
    if (current && ((userId && ctx.userId && userId === ctx.userId) || normName(current.display_name) === normName(authorName))) {
      return current;
    }
    const list = Array.isArray(ctx.publicProfiles) ? ctx.publicProfiles : [];
    const target = normName(authorName);
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (normName(p.display_name) === target || normName(p.username) === target) {
        return p;
      }
    }
    return {
      display_name: authorName || 'Colega',
      avatar_bg: '#475569',
      avatar_emoji: '🎓',
      avatar_img: null,
    };
  }

  function buildAvatarHtml(profileLike, sizeClass) {
    const bg = escapeHtml((profileLike && profileLike.avatar_bg) || '#2563eb');
    const hasImg = Boolean(profileLike && profileLike.avatar_img);
    const cls = `profile-avatar-box ${sizeClass || 'profile-avatar-sm'}${hasImg ? ' has-photo' : ''}`;
    if (hasImg) {
      return `<div class="${cls}" style="--avatar-ring:${bg};background-color:${bg};border-color:${bg};"><img src="${escapeHtml(profileLike.avatar_img)}" alt="${escapeHtml(profileLike.display_name || 'Avatar')}"></div>`;
    }
    return `<div class="${cls}" style="--avatar-ring:${bg};background-color:${bg};">${escapeHtml((profileLike && profileLike.avatar_emoji) || '🎓')}</div>`;
  }

  function getActionMeta(actionType) {
    switch (actionType) {
      case 'powerpoint': return { icon: '📊', label: 'PowerPoint', badgeCls: 'badge-ext-ppt' };
      case 'resumos': return { icon: '📝', label: 'Resumo', badgeCls: 'badge-ext-html' };
      case 'testes': return { icon: '🎯', label: 'Teste', badgeCls: 'badge-tipo-treino' };
      case 'exame': return { icon: '🎓', label: 'Exame', badgeCls: 'badge-tipo-exame' };
      case 'ideia': return { icon: '💡', label: 'Ideia (+3)', badgeCls: 'badge-tipo-exame' };
      case 'aviso': return { icon: '📢', label: 'Aviso', badgeCls: 'badge-mod' };
      default: return { icon: '✨', label: 'Novidade', badgeCls: 'badge-tipo-oficial' };
    }
  }

  function syncBodyClasses() {
    const authed = Boolean(state.ctx && state.ctx.userId);
    document.body.classList.toggle('comm-authed', authed);
    document.body.classList.toggle('chat-dock-open', authed && state.chatMode === 'open');
    document.body.classList.toggle('chat-dock-expanded', authed && state.chatMode === 'expanded');
    document.body.classList.toggle('chat-dock-minimized', authed && state.chatMode === 'minimized');
    document.body.classList.toggle('notif-popover-open', authed && state.notifOpen);
  }

  function isFeedItemUnread(it) {
    const uid = state.ctx && state.ctx.userId;
    if (uid && it.user_id === uid) return false;
    const seen = safeGet(SEEN_FEED_KEY);
    if (!seen) return false;
    return new Date(it.created_at).getTime() > (new Date(seen).getTime() || 0);
  }

  function recomputeUnread() {
    const uid = state.ctx && state.ctx.userId;
    const seenFeed = safeGet(SEEN_FEED_KEY);
    const seenChat = safeGet(SEEN_CHAT_KEY);

    if (!seenFeed) {
      state.unreadFeed = 0;
      safeSet(SEEN_FEED_KEY, new Date().toISOString());
    } else {
      const seenMs = new Date(seenFeed).getTime() || 0;
      state.unreadFeed = state.feed.filter(function (it) {
        if (uid && it.user_id === uid) return false;
        return new Date(it.created_at).getTime() > seenMs;
      }).length;
    }

    if (!seenChat) {
      state.unreadChat = 0;
      safeSet(SEEN_CHAT_KEY, new Date().toISOString());
    } else {
      const seenMs = new Date(seenChat).getTime() || 0;
      state.unreadChat = state.messages.filter(function (m) {
        if (uid && m.user_id === uid) return false;
        return new Date(m.created_at).getTime() > seenMs;
      }).length;
    }

    updateAllBadges();
  }

  function updateAllBadges() {
    const feedLabel = state.unreadFeed > 9 ? '9+' : String(state.unreadFeed || '');
    if (floatingNotifBadge) {
      floatingNotifBadge.textContent = feedLabel;
      floatingNotifBadge.classList.toggle('hidden', !state.unreadFeed);
    }
    if (state.ctx && typeof state.ctx.onUnreadChange === 'function') {
      state.ctx.onUnreadChange(state.unreadFeed, state.unreadChat);
    }
    const launcherBadge = chatDockEl && chatDockEl.querySelector('#chat-launcher-badge');
    if (launcherBadge) {
      launcherBadge.textContent = state.unreadChat > 9 ? '9+' : String(state.unreadChat || '');
      launcherBadge.classList.toggle('hidden', !state.unreadChat);
    }
  }

  function markFeedRead() {
    safeSet(SEEN_FEED_KEY, new Date().toISOString());
    recomputeUnread();
    if (state.notifOpen) renderNotifPopover();
  }

  function markChatRead() {
    safeSet(SEEN_CHAT_KEY, new Date().toISOString());
    recomputeUnread();
  }

  function updateMaxIds() {
    let maxF = state.lastFeedId;
    for (let i = 0; i < state.feed.length; i++) {
      const idNum = Number(state.feed[i].id) || 0;
      if (idNum > maxF) maxF = idNum;
    }
    state.lastFeedId = maxF;

    let maxM = state.lastMsgId;
    for (let i = 0; i < state.messages.length; i++) {
      const idNum = Number(state.messages[i].id) || 0;
      if (idNum > maxM) maxM = idNum;
    }
    state.lastMsgId = maxM;
  }

  async function fetchAll() {
    if (!window.PortalDB) return;
    const client = window.PortalDB.client;
    const [feedRes, chatRes] = await Promise.all([
      client
        .from('activity_feed')
        .select('id, user_id, author_name, action_type, course_id, course_sigla, section, context_label, summary, item_count, created_at')
        .order('created_at', { ascending: false })
        .limit(80),
      client
        .from('chat_messages')
        .select('id, user_id, author_name, body, created_at')
        .order('created_at', { ascending: false })
        .limit(100),
    ]);

    if (!feedRes.error && Array.isArray(feedRes.data)) {
      state.feed = feedRes.data;
    }
    if (!chatRes.error && Array.isArray(chatRes.data)) {
      state.messages = chatRes.data.slice().reverse();
    }
    updateMaxIds();
    recomputeUnread();
  }

  // Polling incremental ultraleve (só pede id > lastId; 2 bytes quando não há nada novo)
  async function pollIncremental() {
    if (!window.PortalDB || !state.ctx || !state.ctx.userId || document.hidden) return;
    const client = window.PortalDB.client;

    const chatVisible = state.chatMode === 'open' || state.chatMode === 'expanded';
    if (chatVisible) {
      try {
        let query = client
          .from('chat_messages')
          .select('id, user_id, author_name, body, created_at')
          .order('id', { ascending: true })
          .limit(30);
        if (state.lastMsgId > 0) query = query.gt('id', state.lastMsgId);
        const { data, error } = await query;
        if (!error && Array.isArray(data) && data.length > 0) {
          let added = false;
          for (let i = 0; i < data.length; i++) {
            if (!state.messages.some(function (m) { return m.id === data[i].id; })) {
              state.messages.push(data[i]);
              added = true;
            }
          }
          if (state.messages.length > 120) {
            state.messages = state.messages.slice(-120);
          }
          if (added) {
            updateMaxIds();
            markChatRead();
            renderChatMessagesOnly(true);
          }
        }
      } catch (e) {}
    }

    if (state.notifOpen) {
      try {
        let query = client
          .from('activity_feed')
          .select('id, user_id, author_name, action_type, course_id, course_sigla, section, context_label, summary, item_count, created_at')
          .order('id', { ascending: false })
          .limit(20);
        if (state.lastFeedId > 0) query = query.gt('id', state.lastFeedId);
        const { data, error } = await query;
        if (!error && Array.isArray(data) && data.length > 0) {
          let added = false;
          for (let i = data.length - 1; i >= 0; i--) {
            if (!state.feed.some(function (x) { return x.id === data[i].id; })) {
              state.feed.unshift(data[i]);
              added = true;
            }
          }
          if (state.feed.length > 80) state.feed.length = 80;
          if (added) {
            updateMaxIds();
            recomputeUnread();
            renderNotifPopover();
          }
        }
      } catch (e) {}
    }
  }

  function ensurePollTimer() {
    const needPoll = state.notifOpen || state.chatMode === 'open' || state.chatMode === 'expanded';
    if (needPoll && !state.pollTimer) {
      state.pollTimer = setInterval(pollIncremental, POLL_MS);
    } else if (!needPoll && state.pollTimer) {
      clearInterval(state.pollTimer);
      state.pollTimer = null;
    }
  }

  async function logActivity({ userId, authorName, actionType, courseId, courseSigla, section, contextLabel, summary, itemCount }) {
    if (!window.PortalDB || !summary) return null;
    try {
      const { data, error } = await window.PortalDB.client
        .from('activity_feed')
        .insert({
          user_id: userId || null,
          author_name: String(authorName || 'Colega').trim(),
          action_type: actionType,
          course_id: courseId || null,
          course_sigla: courseSigla || null,
          section: section || null,
          context_label: contextLabel || null,
          summary: String(summary).trim().slice(0, 280),
          item_count: Math.max(1, parseInt(itemCount, 10) || 1),
        })
        .select('id, user_id, author_name, action_type, course_id, course_sigla, section, context_label, summary, item_count, created_at')
        .single();

      if (error) {
        console.warn('Aviso ao registar novidade:', error.message);
        return null;
      }
      if (data && !state.feed.some(function (x) { return x.id === data.id; })) {
        state.feed.unshift(data);
        if (state.feed.length > 80) state.feed.length = 80;
        updateMaxIds();
        recomputeUnread();
        if (state.notifOpen) renderNotifPopover();
      }
      return data;
    } catch (err) {
      console.warn('Aviso ao registar novidade:', err.message);
      return null;
    }
  }

  async function sendChatMessage(bodyText) {
    const clean = String(bodyText || '').trim();
    if (!clean || !state.ctx || !state.ctx.userId || !window.PortalDB) return;
    const { data, error } = await window.PortalDB.client
      .from('chat_messages')
      .insert({
        user_id: state.ctx.userId,
        author_name: (state.ctx.currentProfile && state.ctx.currentProfile.display_name) || 'Estudante',
        body: clean.slice(0, 1000),
      })
      .select('id, user_id, author_name, body, created_at')
      .single();

    if (error) throw error;
    if (data && !state.messages.some(function (m) { return m.id === data.id; })) {
      state.messages.push(data);
      if (state.messages.length > 120) state.messages.shift();
      updateMaxIds();
    }
    markChatRead();
    return data;
  }

  async function deleteChatMessage(id) {
    const { error } = await window.PortalDB.client
      .from('chat_messages')
      .delete()
      .eq('id', id);
    if (error) throw error;
    state.messages = state.messages.filter(function (m) { return String(m.id) !== String(id); });
  }

  async function deleteFeedItem(id) {
    const { error } = await window.PortalDB.client
      .from('activity_feed')
      .delete()
      .eq('id', id);
    if (error) throw error;
    state.feed = state.feed.filter(function (it) { return String(it.id) !== String(id); });
  }

  function subscribeRealtime() {
    if (!window.PortalDB || state.channel) return;
    try {
      const client = window.PortalDB.client;
      state.channel = client
        .channel('ltdia-community-live')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages' }, function (payload) {
          const row = payload && payload.new;
          if (!row) return;
          if (!state.messages.some(function (m) { return m.id === row.id; })) {
            state.messages.push(row);
            if (state.messages.length > 120) state.messages.shift();
            updateMaxIds();
          }
          const chatVisible = state.chatMode === 'open' || state.chatMode === 'expanded';
          if (chatVisible) {
            markChatRead();
            renderChatMessagesOnly(true);
          } else {
            recomputeUnread();
          }
        })
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'chat_messages' }, function (payload) {
          const oldId = payload && payload.old && payload.old.id;
          if (!oldId) return;
          state.messages = state.messages.filter(function (m) { return m.id !== oldId; });
          if (state.chatMode === 'open' || state.chatMode === 'expanded') {
            renderChatMessagesOnly(false);
          }
        })
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'activity_feed' }, function (payload) {
          const row = payload && payload.new;
          if (!row) return;
          if (!state.feed.some(function (x) { return x.id === row.id; })) {
            state.feed.unshift(row);
            if (state.feed.length > 80) state.feed.length = 80;
            updateMaxIds();
          }
          recomputeUnread();
          if (state.notifOpen) renderNotifPopover();
        })
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'activity_feed' }, function (payload) {
          const oldId = payload && payload.old && payload.old.id;
          if (!oldId) return;
          state.feed = state.feed.filter(function (x) { return x.id !== oldId; });
          recomputeUnread();
          if (state.notifOpen) renderNotifPopover();
        })
        .subscribe();
    } catch (e) {
      console.warn('Realtime indisponível:', e.message);
    }
  }

  /* ==================== DOM FLUTUANTE (NOTIFICAÇÕES + MINI-CHAT) ==================== */

  function ensureMounted() {
    if (state.mounted && rootEl) return;

    rootEl = document.createElement('div');
    rootEl.id = 'ltdia-comm-layer';
    rootEl.className = 'ltdia-comm-layer hidden';
    rootEl.innerHTML = `
      <button id="floating-notif-btn" type="button" class="floating-notif-btn" aria-label="Notificações e Novidades" title="Novidades Recentes">
        <svg class="icon" aria-hidden="true"><use href="#i-bell"></use></svg>
        <span id="floating-notif-badge" class="comm-unread-dot hidden"></span>
      </button>

      <aside id="notif-popover" class="notif-popover hidden" aria-label="Novidades Recentes"></aside>

      <aside id="chat-dock" class="chat-dock" aria-label="Chat do LTDIA Hub"></aside>
    `;

    document.body.appendChild(rootEl);
    floatingNotifBtn = rootEl.querySelector('#floating-notif-btn');
    floatingNotifBadge = rootEl.querySelector('#floating-notif-badge');
    notifPopoverEl = rootEl.querySelector('#notif-popover');
    chatDockEl = rootEl.querySelector('#chat-dock');

    floatingNotifBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      toggleNotifPopover();
    });

    // Fechar Novidades ao clicar fora ou carregar Escape (o Mini-Chat permanece sempre aberto)
    document.addEventListener('click', function (e) {
      if (!state.notifOpen) return;
      if (
        e.target.closest('#notif-popover') ||
        e.target.closest('#floating-notif-btn') ||
        e.target.closest('#hub-notif-btn') ||
        e.target.closest('#mobile-notif-btn')
      ) {
        return;
      }
      closeNotifPopover();
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && state.notifOpen) {
        closeNotifPopover();
      }
    });

    // Impedir que a roda do rato dentro das Novidades ou do Chat faça scroll à página de trás
    function guardWheelScroll(panelEl, scrollSelector) {
      panelEl.addEventListener('wheel', function (e) {
        const listEl = panelEl.querySelector(scrollSelector);
        if (!listEl) {
          e.preventDefault();
          return;
        }
        const canScroll = listEl.scrollHeight > listEl.clientHeight + 1;
        if (!canScroll) {
          e.preventDefault();
          return;
        }
        // Se o cursor estiver sobre o cabeçalho/filtros do painel, encaminha o scroll para a lista interna
        if (!listEl.contains(e.target)) {
          listEl.scrollTop += e.deltaY;
          e.preventDefault();
          return;
        }
        const atTop = listEl.scrollTop <= 0 && e.deltaY < 0;
        const atBottom = listEl.scrollTop + listEl.clientHeight >= listEl.scrollHeight - 1 && e.deltaY > 0;
        if (atTop || atBottom) {
          e.preventDefault();
        }
      }, { passive: false });
    }

    guardWheelScroll(notifPopoverEl, '.notif-list');
    guardWheelScroll(chatDockEl, '#dock-chat-messages');

    state.mounted = true;
  }

  function renderNotifPopover() {
    if (!notifPopoverEl) return;
    notifPopoverEl.classList.toggle('hidden', !state.notifOpen);
    syncBodyClasses();
    if (!state.notifOpen) return;

    const ctx = state.ctx || {};
    const isAdmin = Boolean(ctx.currentProfile && ctx.currentProfile.role === 'admin');
    const uid = ctx.userId;

    const filtered = state.feed.filter(function (it) {
      if (state.feedFilter === 'all') return true;
      if (state.feedFilter === 'testes') return it.action_type === 'testes' || it.action_type === 'exame';
      return it.action_type === state.feedFilter;
    });

    const filters = [
      { id: 'all', label: 'Tudo' },
      { id: 'powerpoint', label: 'PPT' },
      { id: 'resumos', label: 'Resumos' },
      { id: 'testes', label: 'Testes + Exames' },
      { id: 'ideia', label: 'Ideias' },
      { id: 'aviso', label: 'Avisos' },
    ];

    notifPopoverEl.innerHTML = `
      <div class="notif-head">
        <div class="notif-head-title">
          <strong>Novidades Recentes</strong>
          ${state.unreadFeed > 0 ? `<span class="notif-head-count">${state.unreadFeed}</span>` : ''}
        </div>
        <div class="notif-head-actions">
          ${state.unreadFeed > 0 ? `<button type="button" id="notif-mark-read" class="notif-link-btn">Marcar todas como lidas</button>` : ''}
          ${isAdmin ? `<button type="button" id="notif-toggle-notice" class="icon-btn icon-btn-subtle notif-icon-sm" title="Publicar aviso rápido" aria-label="Publicar aviso">📢</button>` : ''}
          <button type="button" id="notif-close-btn" class="icon-btn icon-btn-subtle notif-icon-sm" title="Fechar" aria-label="Fechar">✕</button>
        </div>
      </div>

      <div class="notif-filters">
        ${filters.map(function (f) {
          return `<button type="button" class="comm-pill ${state.feedFilter === f.id ? 'active' : ''}" data-feed-filter="${f.id}">${f.label}</button>`;
        }).join('')}
      </div>

      ${isAdmin && state.postingNotice ? `
        <form id="notif-notice-form" class="notif-notice-form">
          <input id="notif-notice-input" type="text" class="control-input" maxlength="260" placeholder="Escreve um aviso rápido..." required>
          <div class="comm-notice-actions">
            <button type="button" id="notif-notice-cancel" class="btn btn-ghost btn-xs">Cancelar</button>
            <button type="submit" class="btn btn-primary btn-xs">Publicar</button>
          </div>
        </form>
      ` : ''}

      <div class="notif-list">
        ${filtered.length === 0 ? `
          <div class="notif-empty">Ainda não há novidades nesta categoria.</div>
        ` : filtered.map(function (it) {
          const meta = getActionMeta(it.action_type);
          const prof = resolveProfile(it.author_name, it.user_id);
          const unread = isFeedItemUnread(it);
          const canOpen = Boolean(it.course_id && it.section);
          const canDel = Boolean(isAdmin || (uid && it.user_id && uid === it.user_id));
          return `
            <article class="notif-item ${unread ? 'is-unread' : ''} ${canOpen ? 'is-clickable' : ''}" ${canOpen ? `data-notif-open-course="${escapeHtml(it.course_id)}" data-notif-open-section="${escapeHtml(it.section)}"` : ''}>
              ${buildAvatarHtml(prof, 'profile-avatar-sm')}
              <div class="notif-item-body">
                <div class="notif-item-top">
                  <span class="badge ${meta.badgeCls}">${meta.icon} ${meta.label}</span>
                  ${it.course_sigla ? `<span class="comm-course-tag">${escapeHtml(it.course_sigla)}</span>` : ''}
                  <span class="comm-time">${escapeHtml(formatRelativeTime(it.created_at))}</span>
                </div>
                <p class="notif-item-text">${escapeHtml(it.summary)}</p>
              </div>
              ${canDel ? `<button type="button" class="notif-del-btn" data-feed-del="${escapeHtml(it.id)}" title="Remover novidade" aria-label="Remover novidade">✕</button>` : ''}
            </article>
          `;
        }).join('')}
      </div>
    `;

    notifPopoverEl.onclick = async function (e) {
      if (e.target.closest('#notif-close-btn')) {
        closeNotifPopover();
        return;
      }
      if (e.target.closest('#notif-mark-read')) {
        markFeedRead();
        return;
      }
      if (e.target.closest('#notif-toggle-notice')) {
        state.postingNotice = !state.postingNotice;
        renderNotifPopover();
        const inp = notifPopoverEl.querySelector('#notif-notice-input');
        if (inp) inp.focus();
        return;
      }
      if (e.target.closest('#notif-notice-cancel')) {
        state.postingNotice = false;
        renderNotifPopover();
        return;
      }
      const filterBtn = e.target.closest('[data-feed-filter]');
      if (filterBtn) {
        state.feedFilter = filterBtn.getAttribute('data-feed-filter');
        renderNotifPopover();
        return;
      }
      const delBtn = e.target.closest('[data-feed-del]');
      if (delBtn) {
        e.stopPropagation();
        const id = delBtn.getAttribute('data-feed-del');
        if (!window.confirm('Remover esta entrada das novidades?')) return;
        try {
          await deleteFeedItem(id);
          recomputeUnread();
          renderNotifPopover();
        } catch (err) {
          if (state.ctx && state.ctx.showToast) state.ctx.showToast(err.message || 'Erro ao remover novidade.');
        }
        return;
      }
      const openItem = e.target.closest('[data-notif-open-course]');
      if (openItem && state.ctx && typeof state.ctx.onNavigateCourse === 'function') {
        const cid = openItem.getAttribute('data-notif-open-course');
        const sec = openItem.getAttribute('data-notif-open-section');
        markFeedRead();
        state.ctx.onNavigateCourse(cid, sec);
      }
    };

    const noticeForm = notifPopoverEl.querySelector('#notif-notice-form');
    if (noticeForm) {
      noticeForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        const inp = notifPopoverEl.querySelector('#notif-notice-input');
        const txt = inp ? inp.value.trim() : '';
        if (!txt) return;
        await logActivity({
          userId: state.ctx && state.ctx.userId,
          authorName: (state.ctx && state.ctx.currentProfile && state.ctx.currentProfile.display_name) || 'MOD',
          actionType: 'aviso',
          summary: txt,
        });
        state.postingNotice = false;
        markFeedRead();
        renderNotifPopover();
      });
    }
  }

  function buildChatMessagesInnerHtml() {
    const ctx = state.ctx || {};
    const uid = ctx.userId;
    const isAdmin = Boolean(ctx.currentProfile && ctx.currentProfile.role === 'admin');

    if (state.messages.length === 0) {
      return '<div class="notif-empty">Ainda não há mensagens no chat. Envia a primeira!</div>';
    }

    let html = '';
    let lastDay = '';
    for (let i = 0; i < state.messages.length; i++) {
      const m = state.messages[i];
      const day = formatDayLabel(m.created_at);
      if (day && day !== lastDay) {
        lastDay = day;
        html += `<div class="chat-day-divider"><span>${escapeHtml(day)}</span></div>`;
      }
      const isMe = Boolean(uid && m.user_id === uid);
      const canDel = Boolean(isMe || isAdmin);
      const prof = resolveProfile(m.author_name, m.user_id);
      html += `
        <div class="chat-msg ${isMe ? 'is-me' : ''}">
          ${!isMe ? buildAvatarHtml(prof, 'profile-avatar-xs') : ''}
          <div class="chat-bubble">
            <div class="chat-bubble-head">
              <strong>${escapeHtml(m.author_name)}</strong>
              <span class="comm-time">${escapeHtml(formatTimeHm(m.created_at))}</span>
              ${canDel ? `<button type="button" class="chat-del-btn" data-chat-del="${escapeHtml(m.id)}" title="Apagar mensagem" aria-label="Apagar mensagem">✕</button>` : ''}
            </div>
            <div class="chat-bubble-body">${linkifySafe(m.body)}</div>
          </div>
          ${isMe ? buildAvatarHtml(prof, 'profile-avatar-xs') : ''}
        </div>
      `;
    }
    return html;
  }

  function renderChatMessagesOnly(scrollToBottom) {
    if (!chatDockEl) return;
    const box = chatDockEl.querySelector('#dock-chat-messages');
    if (!box) return;
    const wasNearBottom = (box.scrollHeight - box.scrollTop - box.clientHeight) < 80;
    box.innerHTML = buildChatMessagesInnerHtml();
    if (scrollToBottom || wasNearBottom) {
      box.scrollTop = box.scrollHeight;
    }
  }

  function renderChatDock(scrollToBottom) {
    if (!chatDockEl) return;
    syncBodyClasses();
    ensurePollTimer();

    const prevInput = chatDockEl.querySelector('#dock-chat-input');
    const draft = prevInput ? prevInput.value : '';

    chatDockEl.className = `chat-dock is-${state.chatMode}`;

    if (state.chatMode === 'closed') {
      chatDockEl.innerHTML = `
        <button id="chat-launcher-btn" type="button" class="chat-launcher-btn" title="Abrir Chat do LTDIA Hub" aria-label="Abrir Chat">
          <svg class="icon" aria-hidden="true"><use href="#i-chat"></use></svg>
          <span>Chat</span>
          <span id="chat-launcher-badge" class="comm-unread-dot ${state.unreadChat ? '' : 'hidden'}">${state.unreadChat > 9 ? '9+' : (state.unreadChat || '')}</span>
        </button>
      `;
      const btn = chatDockEl.querySelector('#chat-launcher-btn');
      btn.addEventListener('click', function () {
        setChatMode('open');
      });
      return;
    }

    if (state.chatMode === 'minimized') {
      chatDockEl.innerHTML = `
        <div class="chat-window is-minimized">
          <div class="chat-win-header" id="chat-win-restore" role="button" tabindex="0" title="Abrir Chat">
            <div class="chat-win-title">
              <span class="chat-live-dot" aria-hidden="true"></span>
              <strong>Chat · LTDIA Hub</strong>
              ${state.unreadChat > 0 ? `<span class="notif-head-count">${state.unreadChat}</span>` : ''}
            </div>
            <div class="chat-win-controls">
              <button type="button" id="chat-btn-expand" class="chat-ctrl-btn" title="Restaurar" aria-label="Restaurar">⤢</button>
              <button type="button" id="chat-btn-close" class="chat-ctrl-btn" title="Fechar" aria-label="Fechar">✕</button>
            </div>
          </div>
        </div>
      `;
      chatDockEl.querySelector('#chat-win-restore').addEventListener('click', function (e) {
        if (e.target.closest('#chat-btn-close')) {
          setChatMode('closed');
          return;
        }
        setChatMode('open');
      });
      return;
    }

    const isExpanded = state.chatMode === 'expanded';
    chatDockEl.innerHTML = `
      <div class="chat-window ${isExpanded ? 'is-expanded' : ''}">
        <header class="chat-win-header">
          <div class="chat-win-title">
            <span class="chat-live-dot" title="Atualização automática ativa"></span>
            <strong>Chat · LTDIA Hub</strong>
          </div>
          <div class="chat-win-controls">
            <button type="button" id="chat-btn-min" class="chat-ctrl-btn" title="Minimizar" aria-label="Minimizar">—</button>
            <button type="button" id="chat-btn-expand" class="chat-ctrl-btn" title="${isExpanded ? 'Tamanho normal' : 'Expandir'}" aria-label="${isExpanded ? 'Tamanho normal' : 'Expandir'}">${isExpanded ? '⤡' : '⤢'}</button>
            <button type="button" id="chat-btn-close" class="chat-ctrl-btn" title="Fechar" aria-label="Fechar">✕</button>
          </div>
        </header>

        <div id="dock-chat-messages" class="chat-win-messages">${buildChatMessagesInnerHtml()}</div>

        <form id="dock-chat-form" class="chat-win-composer">
          <input id="dock-chat-input" type="text" class="control-input chat-win-input" maxlength="1000" placeholder="Escreve uma mensagem..." autocomplete="off" required>
          <button id="dock-chat-send" type="submit" class="btn btn-primary btn-sm chat-send-btn" title="Enviar" aria-label="Enviar" ${state.sending ? 'disabled' : ''}>➤</button>
        </form>
      </div>
    `;

    const msgBox = chatDockEl.querySelector('#dock-chat-messages');
    if (msgBox && scrollToBottom) {
      msgBox.scrollTop = msgBox.scrollHeight;
    }

    const inputEl = chatDockEl.querySelector('#dock-chat-input');
    if (inputEl && draft) inputEl.value = draft;

    chatDockEl.querySelector('#chat-btn-min').addEventListener('click', function () {
      setChatMode('minimized');
    });
    chatDockEl.querySelector('#chat-btn-expand').addEventListener('click', function () {
      setChatMode(isExpanded ? 'open' : 'expanded');
    });
    chatDockEl.querySelector('#chat-btn-close').addEventListener('click', function () {
      setChatMode('closed');
    });

    msgBox.addEventListener('click', async function (e) {
      const delBtn = e.target.closest('[data-chat-del]');
      if (!delBtn) return;
      const id = delBtn.getAttribute('data-chat-del');
      if (!window.confirm('Apagar esta mensagem?')) return;
      try {
        await deleteChatMessage(id);
        renderChatMessagesOnly(false);
      } catch (err) {
        if (state.ctx && state.ctx.showToast) state.ctx.showToast(err.message || 'Erro ao apagar mensagem.');
      }
    });

    const form = chatDockEl.querySelector('#dock-chat-form');
    inputEl.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        form.requestSubmit();
      }
    });

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (state.sending) return;
      const val = inputEl.value.trim();
      if (!val) return;
      state.sending = true;
      const sendBtn = chatDockEl.querySelector('#dock-chat-send');
      if (sendBtn) sendBtn.disabled = true;
      try {
        await sendChatMessage(val);
        inputEl.value = '';
        renderChatMessagesOnly(true);
        inputEl.focus();
      } catch (err) {
        if (state.ctx && state.ctx.showToast) state.ctx.showToast(err.message || 'Erro ao enviar mensagem.');
      } finally {
        state.sending = false;
        if (sendBtn) sendBtn.disabled = false;
      }
    });
  }

  function setChatMode(nextMode) {
    state.chatMode = nextMode;
    safeSet(CHAT_STATE_KEY, nextMode);
    if (nextMode === 'open' || nextMode === 'expanded') {
      markChatRead();
      pollIncremental();
    }
    renderChatDock(true);
    if (nextMode === 'open' || nextMode === 'expanded') {
      const inp = chatDockEl && chatDockEl.querySelector('#dock-chat-input');
      if (inp) setTimeout(function () { inp.focus(); }, 30);
    }
  }

  function toggleNotifPopover() {
    state.notifOpen = !state.notifOpen;
    ensurePollTimer();
    if (state.notifOpen) {
      pollIncremental();
    }
    renderNotifPopover();
  }

  function closeNotifPopover() {
    if (!state.notifOpen) return;
    state.notifOpen = false;
    ensurePollTimer();
    renderNotifPopover();
  }

  function setActiveScreen(screenName) {
    if (!floatingNotifBtn) return;
    // Em desktop, o sino flutuante só aparece na página da Cadeira e na Moderação (no Hub o sino está na hub-topbar)
    const showFloating = screenName === 'course' || screenName === 'admin';
    floatingNotifBtn.classList.toggle('is-screen-hidden', !showFloating);
    if (rootEl) {
      rootEl.classList.toggle('hidden', screenName === 'auth');
    }
  }

  async function initSession(ctx) {
    ensureMounted();
    state.ctx = ctx;
    const savedMode = safeGet(CHAT_STATE_KEY);
    if (savedMode === 'open' || savedMode === 'minimized' || savedMode === 'expanded' || savedMode === 'closed') {
      state.chatMode = savedMode;
    } else {
      state.chatMode = 'closed';
    }
    if (rootEl) rootEl.classList.remove('hidden');
    syncBodyClasses();
    renderChatDock(true);

    try {
      await fetchAll();
      subscribeRealtime();
      renderChatDock(true);
      if (state.notifOpen) renderNotifPopover();
    } catch (e) {
      console.warn('Erro ao inicializar Notificações/Chat:', e.message);
    }
  }

  function updateContext(patch) {
    state.ctx = Object.assign({}, state.ctx || {}, patch || {});
    if (state.notifOpen) renderNotifPopover();
    if (state.chatMode === 'open' || state.chatMode === 'expanded') renderChatMessagesOnly(false);
  }

  function disconnect() {
    if (state.channel && window.PortalDB) {
      try { window.PortalDB.client.removeChannel(state.channel); } catch (e) {}
    }
    if (state.pollTimer) {
      clearInterval(state.pollTimer);
      state.pollTimer = null;
    }
    state.channel = null;
    state.ctx = null;
    state.feed = [];
    state.messages = [];
    state.lastFeedId = 0;
    state.lastMsgId = 0;
    state.unreadFeed = 0;
    state.unreadChat = 0;
    state.notifOpen = false;
    state.chatMode = 'closed';
    if (rootEl) rootEl.classList.add('hidden');
    if (notifPopoverEl) notifPopoverEl.classList.add('hidden');
    syncBodyClasses();
  }

  window.PortalCommunity = {
    initSession,
    updateContext,
    disconnect,
    toggleNotifPopover,
    closeNotifPopover,
    setChatMode,
    setActiveScreen,
    logActivity,
    fetchAll,
  };
})();
