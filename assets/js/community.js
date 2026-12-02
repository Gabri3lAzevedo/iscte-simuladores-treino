(function () {
  'use strict';

  const SEEN_FEED_KEY = 'portal_last_seen_feed';
  const SEEN_CHAT_KEY = 'portal_last_seen_chat';
  const CHAT_STATE_KEY = 'portal_chat_dock_state'; // 'closed' | 'open' | 'minimized' | 'expanded'
  const POLL_MS = 5000;
  const REF_MIME = 'application/x-ltdia-ref';
  const REF_REGEX = /\[\[REF:(\{[^\n\]]+\})\]\]/g;

  const state = {
    notifOpen: false,
    chatMode: 'closed', // 'closed' | 'open' | 'minimized' | 'expanded'
    lastOpenMode: 'open', // 'open' | 'expanded'
    feedFilter: 'all',
    feed: [],
    messages: [],
    lastFeedId: 0,
    lastMsgId: 0,
    unreadFeed: 0,
    unreadChat: 0,
    channel: null,
    realtimeSubscribed: false,
    pollTimer: null,
    timeTickTimer: null,
    ctx: null,
    sending: false,
    postingNotice: false,
    mounted: false,
    pendingAttachment: null, // { t, c, s, sec, id, n }
    pickerOpen: false,
    pickerQuery: '',
    draggingRef: null,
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
    const target = normName(authorName);
    if (current && ((target && (normName(current.display_name) === target || normName(current.username) === target)) || (!target && userId && ctx.userId && userId === ctx.userId))) {
      return current;
    }
    const list = Array.isArray(ctx.publicProfiles) ? ctx.publicProfiles : [];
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

  function safeHexColor(val) {
    return /^#[0-9a-f]{6}$/i.test(String(val || '').trim()) ? String(val).trim() : '#2563eb';
  }

  function safeAvatarImg(val) {
    const s = String(val || '').trim();
    return /^data:image\/(jpeg|jpg|png|webp|gif);base64,[a-z0-9+/=]+$/i.test(s) ? s : null;
  }

  function buildAvatarHtml(profileLike, sizeClass) {
    const bg = safeHexColor(profileLike && profileLike.avatar_bg);
    const imgSrc = safeAvatarImg(profileLike && profileLike.avatar_img);
    const cls = `profile-avatar-box ${sizeClass || 'profile-avatar-sm'}${imgSrc ? ' has-photo' : ''}`;
    if (imgSrc) {
      return `<div class="${cls}" style="--avatar-ring:${bg};background-color:${bg};border-color:${bg};"><img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(profileLike.display_name || 'Avatar')}"></div>`;
    }
    return `<div class="${cls}" style="--avatar-ring:${bg};background-color:${bg};">${escapeHtml((profileLike && profileLike.avatar_emoji) || '🎓')}</div>`;
  }

  function getActionMeta(actionType) {
    switch (actionType) {
      case 'powerpoint': return { icon: '📊', label: 'PowerPoint', badgeCls: 'badge-ext-ppt' };
      case 'resumos': return { icon: '📝', label: 'Resumo', badgeCls: 'badge-ext-html' };
      case 'testes': return { icon: '🎯', label: 'Teste', badgeCls: 'badge-tipo-treino' };
      case 'exame': return { icon: '🎓', label: 'Exame', badgeCls: 'badge-tipo-exame' };
      case 'ideia': return { icon: '💡', label: 'Ideia', badgeCls: 'badge-tipo-exame' };
      case 'aviso': return { icon: '📢', label: 'Aviso', badgeCls: 'badge-mod' };
      default: return { icon: '✨', label: 'Novidade', badgeCls: 'badge-tipo-oficial' };
    }
  }

  function sanitizeRef(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const t = String(raw.t || raw.sec || '').toLowerCase();
    if (!['powerpoint', 'resumos', 'testes', 'exame'].includes(t)) return null;
    const id = String(raw.id || '').trim().slice(0, 140);
    const c = String(raw.c || '').trim().slice(0, 40);
    if (!id || !c) return null;
    return {
      t,
      c,
      s: String(raw.s || c.toUpperCase()).trim().slice(0, 20),
      sec: String(raw.sec || t).trim().slice(0, 20),
      id,
      n: String(raw.n || 'Recurso').replace(/[\[\]\r\n]+/g, ' ').trim().slice(0, 90),
    };
  }

  function parseChatBody(rawBody) {
    const refs = [];
    const text = String(rawBody || '')
      .replace(REF_REGEX, function (full, jsonStr) {
        try {
          const parsed = sanitizeRef(JSON.parse(jsonStr));
          if (parsed) {
            refs.push(parsed);
            return '';
          }
        } catch (e) {}
        return full;
      })
      .trim();
    return { text, refs };
  }

  function encodeChatBody(userText, attachmentRef) {
    const cleanText = String(userText || '').trim();
    const safeRef = sanitizeRef(attachmentRef);
    if (!safeRef) return cleanText.slice(0, 1000);
    const token = `[[REF:${JSON.stringify(safeRef)}]]`;
    const maxTextLen = Math.max(0, 998 - token.length);
    const trimmedText = cleanText.slice(0, maxTextLen).trim();
    return trimmedText ? `${trimmedText}\n${token}` : token;
  }

  function getDirectOpenUrl(ref) {
    if (ref.t === 'powerpoint' || ref.t === 'resumos') {
      return `material.html?id=${encodeURIComponent(ref.id)}`;
    }
    return `simulador.html?id=${encodeURIComponent(ref.id)}`;
  }

  function buildRefCardHtml(ref) {
    const meta = getActionMeta(ref.t);
    const directUrl = getDirectOpenUrl(ref);
    const isMat = ref.t === 'powerpoint' || ref.t === 'resumos';
    return `
      <div class="chat-ref-card" role="button" tabindex="0"
           data-chat-ref-course="${escapeHtml(ref.c)}"
           data-chat-ref-section="${escapeHtml(ref.sec)}"
           data-chat-ref-id="${escapeHtml(ref.id)}"
           title="Ir para ${escapeHtml(ref.s)} · ${escapeHtml(ref.n)}">
        <div class="chat-ref-top">
          <span class="badge ${meta.badgeCls}">${meta.icon} ${meta.label}</span>
          <span class="comm-course-tag">${escapeHtml(ref.s)}</span>
        </div>
        <div class="chat-ref-bottom">
          <span class="chat-ref-title">${escapeHtml(ref.n)}</span>
          <a class="chat-ref-launch" href="${escapeHtml(directUrl)}" ${isMat && !(window.PortalPWA && window.PortalPWA.isStandalone()) ? 'target="_blank" rel="noopener noreferrer"' : ''} title="Abrir diretamente" aria-label="Abrir diretamente">↗</a>
        </div>
      </div>
    `;
  }

  function isMobileViewport() {
    return window.innerWidth < 640 || (window.innerWidth < 900 && Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches));
  }

  function syncMobileChatTab() {
    const nav = document.getElementById('mobile-bottom-nav');
    if (!nav) return;
    const chatBtn = document.getElementById('mnav-chat-btn');
    const chatActive = isMobileViewport() && (state.chatMode === 'open' || state.chatMode === 'expanded');
    if (chatBtn) {
      chatBtn.classList.toggle('active', chatActive);
      if (chatActive) chatBtn.setAttribute('aria-current', 'page');
      else chatBtn.removeAttribute('aria-current');
    }
    nav.querySelectorAll('.mnav-item[data-section]').forEach(function (btn) {
      if (chatActive) {
        if (btn.classList.contains('active')) {
          btn.setAttribute('data-was-active', '1');
          btn.classList.remove('active');
        }
      } else if (btn.getAttribute('data-was-active') === '1') {
        btn.classList.add('active');
        btn.removeAttribute('data-was-active');
      }
    });
  }

  function syncBodyClasses() {
    const authed = Boolean(state.ctx && state.ctx.userId);
    const chatOpen = authed && (state.chatMode === 'open' || state.chatMode === 'expanded');
    document.body.classList.toggle('comm-authed', authed);
    document.body.classList.toggle('chat-dock-open', authed && state.chatMode === 'open');
    document.body.classList.toggle('chat-dock-expanded', authed && state.chatMode === 'expanded');
    document.body.classList.toggle('chat-dock-minimized', authed && state.chatMode === 'minimized');
    document.body.classList.toggle('notif-popover-open', authed && state.notifOpen);
    if (!chatOpen) document.body.classList.remove('chat-kbd-open');
    syncMobileChatTab();
  }

  function getSeenKey(base) {
    const uid = state.ctx && state.ctx.userId;
    return uid ? `${base}_${uid}` : base;
  }

  function readSeenTs(base) {
    const k = getSeenKey(base);
    return safeGet(k) || safeGet(base);
  }

  function writeSeenTs(base, iso) {
    safeSet(getSeenKey(base), iso);
  }

  function isFeedItemUnread(it) {
    const uid = state.ctx && state.ctx.userId;
    if (uid && it.user_id === uid) return false;
    const seen = readSeenTs(SEEN_FEED_KEY);
    if (!seen) return false;
    return new Date(it.created_at).getTime() > (new Date(seen).getTime() || 0);
  }

  function recomputeUnread() {
    const uid = state.ctx && state.ctx.userId;
    const seenFeed = readSeenTs(SEEN_FEED_KEY);
    const seenChat = readSeenTs(SEEN_CHAT_KEY);

    if (!seenFeed) {
      state.unreadFeed = 0;
      writeSeenTs(SEEN_FEED_KEY, new Date().toISOString());
    } else {
      const seenMs = new Date(seenFeed).getTime() || 0;
      state.unreadFeed = state.feed.filter(function (it) {
        if (uid && it.user_id === uid) return false;
        return new Date(it.created_at).getTime() > seenMs;
      }).length;
    }

    if (!seenChat) {
      state.unreadChat = 0;
      writeSeenTs(SEEN_CHAT_KEY, new Date().toISOString());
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
    writeSeenTs(SEEN_FEED_KEY, new Date().toISOString());
    recomputeUnread();
    if (state.notifOpen) renderNotifPopover();
  }

  function markChatRead() {
    writeSeenTs(SEEN_CHAT_KEY, new Date().toISOString());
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
    const visible = state.notifOpen || state.chatMode === 'open' || state.chatMode === 'expanded';
    const needPoll = visible && !state.realtimeSubscribed;
    if (needPoll && !state.pollTimer) {
      state.pollTimer = setInterval(pollIncremental, POLL_MS);
    } else if (!needPoll && state.pollTimer) {
      clearInterval(state.pollTimer);
      state.pollTimer = null;
    }
    if (state.notifOpen && !state.timeTickTimer) {
      state.timeTickTimer = setInterval(function () {
        if (state.notifOpen && !document.hidden) renderNotifPopover();
      }, 60000);
    } else if (!state.notifOpen && state.timeTickTimer) {
      clearInterval(state.timeTickTimer);
      state.timeTickTimer = null;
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

  async function sendChatMessage(bodyText, attachmentRef) {
    const encoded = encodeChatBody(bodyText, attachmentRef);
    if (!encoded || !state.ctx || !state.ctx.userId || !window.PortalDB) return;
    const { data, error } = await window.PortalDB.client
      .from('chat_messages')
      .insert({
        user_id: state.ctx.userId,
        author_name: (state.ctx.currentProfile && state.ctx.currentProfile.display_name) || 'Estudante',
        body: encoded,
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
        .subscribe(function (status) {
          state.realtimeSubscribed = (status === 'SUBSCRIBED');
          ensurePollTimer();
        });
    } catch (e) {
      console.warn('Realtime indisponível:', e.message);
    }
  }

  function attachRefToChat(ref) {
    const clean = sanitizeRef(ref);
    if (!clean) return;
    state.pendingAttachment = clean;
    state.pickerOpen = false;
    if (state.chatMode === 'closed' || state.chatMode === 'minimized') {
      setChatMode(state.lastOpenMode || 'open');
    } else {
      renderChatDock(false);
      if (!isMobileViewport()) {
        const inp = chatDockEl && chatDockEl.querySelector('#dock-chat-input');
        if (inp) setTimeout(function () { inp.focus(); }, 20);
      }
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
      if (typeof e.composedPath === 'function' && e.composedPath().includes(notifPopoverEl)) return;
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

    document.addEventListener('visibilitychange', function () {
      if (document.hidden || !state.ctx || !state.ctx.userId) return;
      fetchAll().then(function () {
        if (state.chatMode === 'open' || state.chatMode === 'expanded') {
          markChatRead();
          renderChatMessagesOnly(true);
        }
        if (state.notifOpen) renderNotifPopover();
      }).catch(function () {});
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (state.pickerOpen) {
          state.pickerOpen = false;
          renderChatDock(false);
        } else if (state.notifOpen) {
          closeNotifPopover();
        }
      }
    });

    // Impedir que a roda do rato dentro das Novidades ou do Chat faça scroll à página de trás
    function guardWheelScroll(panelEl, scrollSelector) {
      panelEl.addEventListener('wheel', function (e) {
        const pickerList = panelEl.querySelector('.chat-picker-list');
        const listEl = (pickerList && pickerList.contains(e.target))
          ? pickerList
          : panelEl.querySelector(scrollSelector);
        if (!listEl) {
          e.preventDefault();
          return;
        }
        const canScroll = listEl.scrollHeight > listEl.clientHeight + 1;
        if (!canScroll) {
          e.preventDefault();
          return;
        }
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

    // Drag & Drop global de itens (PowerPoint, Resumo, Teste, Exame) -> Chat
    document.addEventListener('dragstart', function (e) {
      if (!state.ctx || !state.ctx.userId) return;
      if (window.PortalPWA && window.PortalPWA.isTouchDevice()) return;
      if (e.target && e.target.closest && e.target.closest('input, textarea, select')) return;
      const row = e.target && e.target.closest ? e.target.closest('.sim-row[data-item-id], .mat-row[data-item-id]') : null;
      if (!row) return;
      const ref = sanitizeRef({
        t: row.getAttribute('data-ref-type'),
        c: row.getAttribute('data-ref-course'),
        s: row.getAttribute('data-ref-sigla'),
        sec: row.getAttribute('data-ref-section'),
        id: row.getAttribute('data-item-id'),
        n: row.getAttribute('data-ref-title'),
      });
      if (!ref) return;
      state.draggingRef = ref;
      row.classList.add('is-dragging-row');
      document.body.classList.add('is-dragging-ref');
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'copy';
        try {
          e.dataTransfer.setData(REF_MIME, JSON.stringify(ref));
          e.dataTransfer.setData('text/plain', ref.n);
        } catch (err) {}
      }
    });

    document.addEventListener('dragend', function () {
      state.draggingRef = null;
      document.body.classList.remove('is-dragging-ref');
      if (chatDockEl) chatDockEl.classList.remove('is-drop-hover');
      document.querySelectorAll('.is-dragging-row').forEach(function (el) {
        el.classList.remove('is-dragging-row');
      });
    });

    chatDockEl.addEventListener('dragover', function (e) {
      const hasRef = Boolean(state.draggingRef) || Boolean(e.dataTransfer && Array.from(e.dataTransfer.types || []).includes(REF_MIME));
      if (!hasRef) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      chatDockEl.classList.add('is-drop-hover');
    });

    chatDockEl.addEventListener('dragleave', function (e) {
      if (!chatDockEl.contains(e.relatedTarget)) {
        chatDockEl.classList.remove('is-drop-hover');
      }
    });

    chatDockEl.addEventListener('drop', function (e) {
      chatDockEl.classList.remove('is-drop-hover');
      let ref = state.draggingRef;
      if (!ref && e.dataTransfer) {
        try {
          const raw = e.dataTransfer.getData(REF_MIME);
          if (raw) ref = sanitizeRef(JSON.parse(raw));
        } catch (err) {}
      }
      if (!ref) return;
      e.preventDefault();
      state.draggingRef = null;
      document.body.classList.remove('is-dragging-ref');
      attachRefToChat(ref);
      if (state.ctx && state.ctx.showToast) {
        state.ctx.showToast(`Anexado ao chat: "${ref.n}"`);
      }
    });

    if (window.visualViewport) {
      const syncViewportHeight = function () {
        if (!chatDockEl) return;
        const isOpen = state.chatMode === 'open' || state.chatMode === 'expanded';
        if (!isMobileViewport() || !isOpen) {
          chatDockEl.style.height = '';
          chatDockEl.style.top = '';
          document.body.classList.remove('chat-kbd-open');
          return;
        }
        const vv = window.visualViewport;
        const kbdOpen = (window.innerHeight - vv.height) > 120;
        document.body.classList.toggle('chat-kbd-open', kbdOpen);
        if (kbdOpen) {
          const inCourse = document.body.classList.contains('screen-course');
          const topPx = inCourse ? 50 : 0;
          chatDockEl.style.top = `${Math.round(vv.offsetTop + topPx)}px`;
          chatDockEl.style.height = `${Math.max(200, Math.round(vv.height - topPx))}px`;
          const box = chatDockEl.querySelector('#dock-chat-messages');
          if (box) box.scrollTop = box.scrollHeight;
        } else {
          chatDockEl.style.top = '';
          chatDockEl.style.height = '';
        }
      };
      window.visualViewport.addEventListener('resize', syncViewportHeight);
      window.visualViewport.addEventListener('scroll', syncViewportHeight);
    }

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
          let ptsSuffix = "";
          if (it.action_type === "ideia") {
            const mPts = String(it.summary || "").match(/[+]([0-9]+)[ ]*pts?/i);
            ptsSuffix = ` (+${mPts ? mPts[1] : 3})`;
          } else if (["powerpoint", "resumos", "testes", "exame"].includes(it.action_type)) {
            const cnt = Math.max(1, parseInt(it.item_count, 10) || 1);
            ptsSuffix = ` (+${cnt})`;
          }
          const unread = isFeedItemUnread(it);
          const canOpen = Boolean(it.course_id && it.section);
          const canDel = Boolean(isAdmin || (uid && it.user_id && uid === it.user_id));
          return `
            <article class="notif-item ${unread ? 'is-unread' : ''} ${canOpen ? 'is-clickable' : ''}" ${canOpen ? `data-notif-open-course="${escapeHtml(it.course_id)}" data-notif-open-section="${escapeHtml(it.section)}"` : ''}>
              ${buildAvatarHtml(prof, 'profile-avatar-sm')}
              <div class="notif-item-body">
                <div class="notif-item-top">
                  <span class="badge ${meta.badgeCls}">${meta.icon} ${meta.label}${ptsSuffix}</span>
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
      e.stopPropagation();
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
        closeNotifPopover();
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
      return '<div class="notif-empty">Ainda não há mensagens no chat. Envia a primeira ou arrasta um exame, teste, resumo ou PPT para aqui!</div>';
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
      const parsed = parseChatBody(m.body);

      html += `
        <div class="chat-msg ${isMe ? 'is-me' : ''}">
          ${!isMe ? buildAvatarHtml(prof, 'profile-avatar-xs') : ''}
          <div class="chat-bubble">
            <div class="chat-bubble-head">
              <strong>${escapeHtml(m.author_name)}</strong>
              <span class="comm-time">${escapeHtml(formatTimeHm(m.created_at))}</span>
              ${canDel ? `<button type="button" class="chat-del-btn" data-chat-del="${escapeHtml(m.id)}" title="Apagar mensagem" aria-label="Apagar mensagem">✕</button>` : ''}
            </div>
            ${parsed.text ? `<div class="chat-bubble-body">${linkifySafe(parsed.text)}</div>` : ''}
            ${parsed.refs.length ? `<div class="chat-ref-stack">${parsed.refs.map(buildRefCardHtml).join('')}</div>` : ''}
          </div>
          ${isMe ? buildAvatarHtml(prof, 'profile-avatar-xs') : ''}
        </div>
      `;
    }
    return html;
  }

  function buildPickerListHtml() {
    const ctx = state.ctx || {};
    const allItems = typeof ctx.getCatalogItems === 'function' ? ctx.getCatalogItems() : [];
    const q = state.pickerQuery.trim().toLowerCase();
    const filtered = allItems.filter(function (item) {
      if (!q) return true;
      return `${item.n} ${item.s} ${item.t}`.toLowerCase().includes(q);
    }).slice(0, 35);

    if (filtered.length === 0) {
      return '<div class="chat-picker-empty">Nenhum recurso encontrado.</div>';
    }

    return filtered.map(function (item, idx) {
      const meta = getActionMeta(item.t);
      return `
        <button type="button" class="chat-picker-item" data-pick-idx="${idx}">
          <span class="badge ${meta.badgeCls}">${meta.icon}</span>
          <span class="comm-course-tag">${escapeHtml(item.s)}</span>
          <span class="chat-picker-name">${escapeHtml(item.n)}</span>
        </button>
      `;
    }).join('');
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
        <button id="chat-launcher-btn" type="button" class="chat-launcher-btn" title="Abrir Chat do LTDIA Hub (ou arrasta um recurso para aqui)" aria-label="Abrir Chat">
          <svg class="icon" aria-hidden="true"><use href="#i-chat"></use></svg>
          <span>Chat</span>
          <span id="chat-launcher-badge" class="comm-unread-dot ${state.unreadChat ? '' : 'hidden'}">${state.unreadChat > 9 ? '9+' : (state.unreadChat || '')}</span>
        </button>
      `;
      chatDockEl.querySelector('#chat-launcher-btn').addEventListener('click', function () {
        setChatMode(state.lastOpenMode || 'open');
      });
      return;
    }

    if (state.chatMode === 'minimized') {
      chatDockEl.innerHTML = `
        <div class="chat-window is-minimized">
          <div class="chat-win-header" id="chat-win-restore" role="button" tabindex="0" title="Abrir Chat (ou arrasta um recurso para aqui)">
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
        setChatMode(state.lastOpenMode || 'open');
      });
      return;
    }

    const isExpanded = state.chatMode === 'expanded';
    const pendingMeta = state.pendingAttachment ? getActionMeta(state.pendingAttachment.t) : null;

    chatDockEl.innerHTML = `
      <div class="chat-window ${isExpanded ? 'is-expanded' : ''}">
        <header class="chat-win-header" id="chat-win-header" title="Clica para recolher o chat">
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

        <div class="chat-drop-hint" aria-hidden="true">📎 Solta aqui para anexar ao Chat</div>

        <div id="dock-chat-messages" class="chat-win-messages">${buildChatMessagesInnerHtml()}</div>

        ${state.pickerOpen ? `
          <div class="chat-picker-panel">
            <div class="chat-picker-head">
              <input id="chat-picker-search" type="search" class="control-input chat-picker-search" value="${escapeHtml(state.pickerQuery)}" placeholder="Pesquisar PPT, resumo, teste ou exame..." autocomplete="off">
              <button type="button" id="chat-picker-close" class="chat-ctrl-btn" aria-label="Fechar">✕</button>
            </div>
            <div id="chat-picker-list" class="chat-picker-list">${buildPickerListHtml()}</div>
          </div>
        ` : ''}

        ${state.pendingAttachment ? `
          <div class="chat-pending-ref">
            <span class="badge ${pendingMeta.badgeCls}">${pendingMeta.icon} ${pendingMeta.label}</span>
            <span class="comm-course-tag">${escapeHtml(state.pendingAttachment.s)}</span>
            <span class="chat-pending-name">${escapeHtml(state.pendingAttachment.n)}</span>
            <button type="button" id="chat-pending-clear" class="chat-ctrl-btn" title="Remover anexo" aria-label="Remover anexo">✕</button>
          </div>
        ` : ''}

        <div id="dock-chat-form" class="chat-win-composer" role="group" aria-label="Enviar mensagem">
          <button type="button" id="chat-attach-btn" class="chat-attach-btn ${state.pickerOpen ? 'active' : ''}" title="Anexar PowerPoint, Resumo, Teste ou Exame (também podes arrastar)" aria-label="Anexar recurso">📎</button>
          <textarea id="dock-chat-input" rows="1" class="control-input chat-win-input" maxlength="1000" placeholder="${state.pendingAttachment ? 'Adiciona uma mensagem (opcional)...' : 'Escreve uma mensagem...'}" autocomplete="off" autocorrect="on" autocapitalize="sentences" enterkeyhint="send" inputmode="text" data-lpignore="true" data-1p-ignore="true" data-form-type="other"></textarea>
          <button id="dock-chat-send" type="button" class="btn btn-primary btn-sm chat-send-btn" title="Enviar" aria-label="Enviar" ${state.sending ? 'disabled' : ''}>➤</button>
        </div>
      </div>
    `;

    const msgBox = chatDockEl.querySelector('#dock-chat-messages');
    if (msgBox && scrollToBottom) {
      msgBox.scrollTop = msgBox.scrollHeight;
    }

    const inputEl = chatDockEl.querySelector('#dock-chat-input');
    if (inputEl && draft) inputEl.value = draft;

    // Clicar no cabeçalho do chat: recolhe em desktop; em mobile não minimiza acidentalmente
    chatDockEl.querySelector('#chat-win-header').addEventListener('click', function (e) {
      if (e.target.closest('.chat-win-controls')) return;
      if (isMobileViewport()) return;
      setChatMode('minimized');
    });

    chatDockEl.querySelector('#chat-btn-min').addEventListener('click', function () {
      setChatMode('minimized');
    });
    chatDockEl.querySelector('#chat-btn-expand').addEventListener('click', function () {
      setChatMode(isExpanded ? 'open' : 'expanded');
    });
    chatDockEl.querySelector('#chat-btn-close').addEventListener('click', function () {
      setChatMode('closed');
    });

    chatDockEl.querySelector('#chat-attach-btn').addEventListener('click', function () {
      state.pickerOpen = !state.pickerOpen;
      state.pickerQuery = '';
      renderChatDock(false);
      if (state.pickerOpen) {
        const ps = chatDockEl.querySelector('#chat-picker-search');
        if (ps) ps.focus();
      }
    });

    const clearPendingBtn = chatDockEl.querySelector('#chat-pending-clear');
    if (clearPendingBtn) {
      clearPendingBtn.addEventListener('click', function () {
        state.pendingAttachment = null;
        renderChatDock(false);
      });
    }

    // Picker events
    if (state.pickerOpen) {
      const pickerSearch = chatDockEl.querySelector('#chat-picker-search');
      const pickerList = chatDockEl.querySelector('#chat-picker-list');
      const pickerClose = chatDockEl.querySelector('#chat-picker-close');

      if (pickerClose) {
        pickerClose.addEventListener('click', function () {
          state.pickerOpen = false;
          renderChatDock(false);
        });
      }

      if (pickerSearch) {
        pickerSearch.addEventListener('input', function (e) {
          state.pickerQuery = e.target.value;
          if (pickerList) pickerList.innerHTML = buildPickerListHtml();
        });
      }

      if (pickerList) {
        pickerList.addEventListener('click', function (e) {
          const itemBtn = e.target.closest('[data-pick-idx]');
          if (!itemBtn) return;
          const idx = parseInt(itemBtn.getAttribute('data-pick-idx'), 10);
          const allItems = state.ctx && typeof state.ctx.getCatalogItems === 'function' ? state.ctx.getCatalogItems() : [];
          const q = state.pickerQuery.trim().toLowerCase();
          const filtered = allItems.filter(function (it) {
            if (!q) return true;
            return `${it.n} ${it.s} ${it.t}`.toLowerCase().includes(q);
          }).slice(0, 35);
          if (filtered[idx]) {
            attachRefToChat(filtered[idx]);
          }
        });
      }
    }

    // Cliques dentro das mensagens (apagar + abrir anexo)
    msgBox.addEventListener('click', async function (e) {
      if (e.target.closest('.chat-ref-launch')) {
        return; // deixa abrir o link direto normalmente
      }

      const refCard = e.target.closest('.chat-ref-card[data-chat-ref-id]');
      if (refCard && state.ctx && typeof state.ctx.onOpenRef === 'function') {
        state.ctx.onOpenRef({
          c: refCard.getAttribute('data-chat-ref-course'),
          sec: refCard.getAttribute('data-chat-ref-section'),
          id: refCard.getAttribute('data-chat-ref-id'),
        });
        return;
      }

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

    msgBox.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const refCard = e.target.closest('.chat-ref-card[data-chat-ref-id]');
      if (!refCard || e.target.closest('.chat-ref-launch')) return;
      e.preventDefault();
      if (state.ctx && typeof state.ctx.onOpenRef === 'function') {
        state.ctx.onOpenRef({
          c: refCard.getAttribute('data-chat-ref-course'),
          sec: refCard.getAttribute('data-chat-ref-section'),
          id: refCard.getAttribute('data-chat-ref-id'),
        });
      }
    });

    const sendBtnEl = chatDockEl.querySelector('#dock-chat-send');
    async function handleChatSend() {
      if (state.sending) return;
      const val = inputEl.value.trim();
      if (!val && !state.pendingAttachment) return;
      state.sending = true;
      if (sendBtnEl) sendBtnEl.disabled = true;
      try {
        const attachToSend = state.pendingAttachment;
        const hadExtras = Boolean(attachToSend || state.pickerOpen);
        await sendChatMessage(val, attachToSend);
        inputEl.value = '';
        inputEl.style.height = '36px';
        state.pendingAttachment = null;
        state.pickerOpen = false;
        if (hadExtras) {
          renderChatDock(true);
          if (!isMobileViewport()) {
            const nextInp = chatDockEl.querySelector('#dock-chat-input');
            if (nextInp) nextInp.focus();
          }
        } else {
          renderChatMessagesOnly(true);
          if (!isMobileViewport()) inputEl.focus();
        }
      } catch (err) {
        if (state.ctx && state.ctx.showToast) state.ctx.showToast(err.message || 'Erro ao enviar mensagem.');
      } finally {
        state.sending = false;
        const nextSend = chatDockEl.querySelector('#dock-chat-send');
        if (nextSend) nextSend.disabled = false;
      }
    }

    if (sendBtnEl) {
      sendBtnEl.addEventListener('click', handleChatSend);
    }

    function autoGrowInput() {
      inputEl.style.height = 'auto';
      inputEl.style.height = Math.min(96, Math.max(36, inputEl.scrollHeight)) + 'px';
    }
    inputEl.addEventListener('input', autoGrowInput);
    autoGrowInput();

    inputEl.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        handleChatSend();
      }
    });
  }

  function setChatMode(nextMode) {
    if (nextMode === 'open' || nextMode === 'expanded') {
      state.lastOpenMode = nextMode;
    }
    if (nextMode === 'closed' || nextMode === 'minimized') {
      state.pickerOpen = false;
    }
    state.chatMode = nextMode;
    safeSet(CHAT_STATE_KEY, nextMode);
    if (nextMode === 'open' || nextMode === 'expanded') {
      markChatRead();
      pollIncremental();
    }
    renderChatDock(true);
    if ((nextMode === 'open' || nextMode === 'expanded') && !isMobileViewport()) {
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
    if (isMobileViewport()) {
      state.chatMode = 'closed';
      state.lastOpenMode = 'open';
    } else if (savedMode === 'open' || savedMode === 'minimized' || savedMode === 'expanded' || savedMode === 'closed') {
      state.chatMode = savedMode;
      if (savedMode === 'open' || savedMode === 'expanded') state.lastOpenMode = savedMode;
    } else {
      state.chatMode = 'closed';
    }
    if (rootEl) rootEl.classList.remove('hidden');
    syncBodyClasses();
    renderChatDock(true);

    try {
      await fetchAll();
      if (state.chatMode === 'open' || state.chatMode === 'expanded') {
        markChatRead();
      }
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
    state.pendingAttachment = null;
    state.pickerOpen = false;
    state.draggingRef = null;
    document.body.classList.remove('is-dragging-ref');
    if (rootEl) rootEl.classList.add('hidden');
    if (notifPopoverEl) notifPopoverEl.classList.add('hidden');
    syncBodyClasses();
  }

  function closeOverlayForBack() {
    if (state.pickerOpen) {
      state.pickerOpen = false;
      renderChatDock(false);
      return true;
    }
    if (state.notifOpen) {
      closeNotifPopover();
      return true;
    }
    const isMobile = window.innerWidth < 640 || (window.innerWidth < 900 && window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    if (isMobile && (state.chatMode === 'open' || state.chatMode === 'expanded')) {
      setChatMode('closed');
      return true;
    }
    return false;
  }

  window.PortalCommunity = {
    initSession,
    updateContext,
    disconnect,
    toggleNotifPopover,
    closeNotifPopover,
    closeOverlayForBack,
    setChatMode,
    setActiveScreen,
    attachRefToChat,
    logActivity,
    fetchAll,
  };
})();
