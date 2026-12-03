(function () {
  'use strict';

  const SEEN_FEED_KEY = 'portal_last_seen_feed';
  const SEEN_CHAT_KEY = 'portal_last_seen_chat';
  const CHAT_STATE_KEY = 'portal_chat_dock_state'; // 'closed' | 'open' | 'minimized' | 'expanded'
  const POLL_MS = 5000;
  const REF_MIME = 'application/x-ltdia-ref';
  const REF_REGEX = /\[\[REF:(\{[^\n\]]+\})\]\]/g;
  const REACTION_EMOJIS = ['👍', '🔥', '😂', '❤️', '👏', '🤯'];
  const CHAT_SELECT_V27 = 'id, user_id, author_name, body, reply_to_id, reply_author, reply_excerpt, is_pinned, edited_at, created_at';
  const CHAT_SELECT_EXT = 'id, user_id, author_name, body, reply_to_id, reply_author, reply_excerpt, created_at';
  const CHAT_SELECT_BASE = 'id, user_id, author_name, body, created_at';
  let supportsPinEditCols = true;
  let supportsReplyCols = true;
  let supportsReactionsTable = true;

  function getChatSelect() {
    if (supportsPinEditCols && supportsReplyCols) return CHAT_SELECT_V27;
    if (supportsReplyCols) return CHAT_SELECT_EXT;
    return CHAT_SELECT_BASE;
  }

  const state = {
    notifOpen: false,
    chatMode: 'closed', // 'closed' | 'open' | 'minimized' | 'expanded'
    lastOpenMode: 'open', // 'open' | 'expanded'
    feedFilter: 'all',
    feed: [],
    messages: [],
    pinnedMessage: null,
    pinnedExpanded: false,
    reactions: [], // { message_id, user_id, emoji }
    replyingTo: null, // { id, author, excerpt }
    editingMsgId: null,
    unreadDividerBeforeId: null,
    mentionState: null, // { start, query, items, index }
    reactPickerMsgId: null,
    lastFeedId: 0,
    lastMsgId: 0,
    unreadFeed: 0,
    unreadChat: 0,
    channel: null,
    presenceChannel: null,
    presenceSubscribed: false,
    presenceMeta: { screen: 'hub', courseId: null, courseSigla: null, section: null },
    onlineUsers: [],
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

  const U = window.PortalUtils || {};
  const safeGet = U.safeGet || function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const safeSet = U.safeSet || function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };
  const escapeHtml = U.escapeHtml || function (v) { return String(v == null ? '' : v); };

  function getKnownProfilesList() {
    const ctx = state.ctx || {};
    const out = [];
    const seen = new Set();
    const pushProf = function (p) {
      if (!p || (!p.username && !p.display_name)) return;
      const key = normName(p.username || p.display_name);
      if (!key || seen.has(key)) return;
      seen.add(key);
      out.push(p);
    };
    if (ctx.currentProfile) pushProf(ctx.currentProfile);
    if (Array.isArray(ctx.publicProfiles)) ctx.publicProfiles.forEach(pushProf);
    return out;
  }

  function formatChatText(rawText) {
    const escaped = escapeHtml(rawText);
    const codeTokens = [];

    // 1. Isolar `código inline` antes de linkificar e detetar menções
    let work = escaped.replace(/`([^`\n]{1,220})`/g, function (_m, inner) {
      const idx = codeTokens.length;
      codeTokens.push(`<code class="chat-inline-code">${inner}</code>`);
      return `@@CODE_${idx}@@`;
    });

    // 2. Linkificar URLs sem apanhar pontuação final solta
    work = work.replace(/(https?:\/\/[^\s<]+)/gi, function (match) {
      if (match.includes('@@CODE_')) return match;
      const trimmed = match.replace(/[.,;:!?)]+$/, '');
      const trail = match.slice(trimmed.length);
      return `<a href="${trimmed}" target="_blank" rel="noopener noreferrer">${trimmed}</a>${trail}`;
    });

    // 3. Destacar menções @colega (conhecidos) e detetar menção ao próprio utilizador
    const profiles = getKnownProfilesList();
    const curProf = state.ctx && state.ctx.currentProfile;
    const myUname = curProf ? normName(curProf.username) : '';
    const myDname = curProf ? normName(curProf.display_name) : '';
    const myFirst = myDname ? myDname.split(' ')[0] : '';
    let mentionedMe = false;

    work = work.replace(/(^|[\s(>])@([a-zA-Z0-9._\u00C0-\u024F-]{2,32})/g, function (full, prefix, token) {
      const cleanToken = token.replace(/[.,;:!?)]+$/, '');
      const trail = token.slice(cleanToken.length);
      const tNorm = normName(cleanToken);
      if (!tNorm) return full;

      const isSelf = Boolean(
        (myUname && tNorm === myUname) ||
        (myDname && tNorm === myDname) ||
        (myFirst && myFirst.length >= 3 && tNorm === myFirst)
      );
      const known = isSelf || profiles.some(function (p) {
        const u = normName(p.username);
        const d = normName(p.display_name);
        const f = d ? d.split(' ')[0] : '';
        return tNorm === u || tNorm === d || (f.length >= 3 && tNorm === f);
      });
      if (!known) return full;
      if (isSelf) mentionedMe = true;
      return `${prefix}<span class="chat-mention${isSelf ? ' is-self' : ''}">@${cleanToken}</span>${trail}`;
    });

    // 4. Restaurar `código inline` e quebras de linha
    work = work
      .replace(/@@CODE_(\d+)@@/g, function (_m, i) { return codeTokens[Number(i)] || ''; })
      .replace(/\n/g, '<br>');

    return { html: work, mentionedMe };
  }

  const normName = U.normName;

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

  const buildAvatarHtml = U.buildAvatarHtml;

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
    const out = {
      t,
      c,
      s: String(raw.s || c.toUpperCase()).trim().slice(0, 20),
      sec: String(raw.sec || t).trim().slice(0, 20),
      id,
      n: String(raw.n || 'Recurso').replace(/[\[\]\r\n]+/g, ' ').trim().slice(0, 90),
    };
    if (raw.k === 'mat') out.k = 'mat';
    return out;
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
    if (ref.k === 'mat' || ref.t === 'powerpoint' || ref.t === 'resumos') {
      return `material.html?id=${encodeURIComponent(ref.id)}`;
    }
    return `simulador.html?id=${encodeURIComponent(ref.id)}`;
  }

  function buildRefCardHtml(ref) {
    const meta = getActionMeta(ref.t);
    const directUrl = getDirectOpenUrl(ref);
    const isMat = ref.k === 'mat' || ref.t === 'powerpoint' || ref.t === 'resumos';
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

  const isMobileViewport = U.isMobileViewport || function () { return window.innerWidth < 640; };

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
    return safeGet(getSeenKey(base));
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

    const chatPromise = (async function () {
      const r1 = await client
        .from('chat_messages')
        .select(getChatSelect())
        .order('created_at', { ascending: false })
        .limit(100);
      if (r1.error && supportsPinEditCols && /is_pinned|edited_at|column|schema cache/i.test(r1.error.message || '')) {
        supportsPinEditCols = false;
        const r2 = await client.from('chat_messages').select(getChatSelect()).order('created_at', { ascending: false }).limit(100);
        if (r2.error && supportsReplyCols && /reply_|column|schema cache/i.test(r2.error.message || '')) {
          supportsReplyCols = false;
          return client.from('chat_messages').select(CHAT_SELECT_BASE).order('created_at', { ascending: false }).limit(100);
        }
        return r2;
      }
      if (r1.error && supportsReplyCols && /reply_|column|schema cache/i.test(r1.error.message || '')) {
        supportsReplyCols = false;
        return client.from('chat_messages').select(CHAT_SELECT_BASE).order('created_at', { ascending: false }).limit(100);
      }
      return r1;
    })();

    const reactPromise = supportsReactionsTable
      ? client.from('chat_reactions').select('message_id, user_id, emoji').then(function (r) {
          if (r.error && /chat_reactions|does not exist|schema cache/i.test(r.error.message || '')) {
            supportsReactionsTable = false;
            return { data: [] };
          }
          return r;
        })
      : Promise.resolve({ data: [] });

    const [feedRes, chatRes, reactRes] = await Promise.all([
      client
        .from('activity_feed')
        .select('id, user_id, author_name, action_type, course_id, course_sigla, section, context_label, summary, item_count, created_at')
        .order('created_at', { ascending: false })
        .limit(80),
      chatPromise,
      reactPromise,
    ]);

    if (!feedRes.error && Array.isArray(feedRes.data)) {
      state.feed = feedRes.data;
    }
    if (!chatRes.error && Array.isArray(chatRes.data)) {
      state.messages = chatRes.data.slice().reverse();
      let pinned = null;
      for (let i = state.messages.length - 1; i >= 0; i--) {
        if (state.messages[i].is_pinned) { pinned = state.messages[i]; break; }
      }
      state.pinnedMessage = pinned;
      if (!pinned && supportsPinEditCols) {
        client
          .from('chat_messages')
          .select(getChatSelect())
          .eq('is_pinned', true)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()
          .then(function (pr) {
            if (pr && !pr.error && pr.data) {
              state.pinnedMessage = pr.data;
              if (state.chatMode === 'open' || state.chatMode === 'expanded') renderChatDock(false);
            }
          })
          .catch(function () {});
      }
    }
    if (reactRes && !reactRes.error && Array.isArray(reactRes.data)) {
      state.reactions = reactRes.data;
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
          .select(getChatSelect())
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

  async function sendChatMessage(bodyText, attachmentRef, replyObj) {
    const encoded = encodeChatBody(bodyText, attachmentRef);
    if (!encoded || !state.ctx || !state.ctx.userId || !window.PortalDB) return;
    const payload = {
      user_id: state.ctx.userId,
      author_name: (state.ctx.currentProfile && state.ctx.currentProfile.display_name) || 'Estudante',
      body: encoded,
    };
    if (supportsReplyCols && replyObj && replyObj.id) {
      payload.reply_to_id = replyObj.id;
      payload.reply_author = String(replyObj.author || 'Colega').slice(0, 60);
      payload.reply_excerpt = String(replyObj.excerpt || '').slice(0, 120);
    }

    let res = await window.PortalDB.client
      .from('chat_messages')
      .insert(payload)
      .select(getChatSelect())
      .single();

    if (res.error && supportsReplyCols && /reply_|column|schema cache/i.test(res.error.message || '')) {
      supportsReplyCols = false;
      delete payload.reply_to_id;
      delete payload.reply_author;
      delete payload.reply_excerpt;
      res = await window.PortalDB.client
        .from('chat_messages')
        .insert(payload)
        .select(CHAT_SELECT_BASE)
        .single();
    }

    if (res.error) throw res.error;
    const data = res.data;
    if (data && !state.messages.some(function (m) { return m.id === data.id; })) {
      state.messages.push(data);
      if (state.messages.length > 120) state.messages.shift();
      updateMaxIds();
    }
    markChatRead();
    return data;
  }

  async function toggleChatReaction(messageId, emoji) {
    if (!window.PortalDB || !state.ctx || !state.ctx.userId) return;
    if (!supportsReactionsTable) {
      if (state.ctx.showToast) state.ctx.showToast('Executa "fase6_extras_v25.sql" no Supabase para ativar reações.');
      return;
    }
    const uid = state.ctx.userId;
    const mid = Number(messageId);
    const exists = state.reactions.some(function (r) {
      return Number(r.message_id) === mid && r.user_id === uid && r.emoji === emoji;
    });
    const client = window.PortalDB.client;
    if (exists) {
      state.reactions = state.reactions.filter(function (r) {
        return !(Number(r.message_id) === mid && r.user_id === uid && r.emoji === emoji);
      });
      renderChatMessagesOnly(false);
      const { error } = await client
        .from('chat_reactions')
        .delete()
        .eq('message_id', mid)
        .eq('user_id', uid)
        .eq('emoji', emoji);
      if (error) console.warn('Erro ao remover reação:', error.message);
    } else {
      state.reactions.push({ message_id: mid, user_id: uid, emoji });
      renderChatMessagesOnly(false);
      const { error } = await client
        .from('chat_reactions')
        .upsert({ message_id: mid, user_id: uid, emoji }, { onConflict: 'message_id,user_id,emoji', ignoreDuplicates: true });
      if (error) {
        if (/chat_reactions|does not exist|schema cache/i.test(error.message || '')) {
          supportsReactionsTable = false;
        }
        state.reactions = state.reactions.filter(function (r) {
          return !(Number(r.message_id) === mid && r.user_id === uid && r.emoji === emoji);
        });
        renderChatMessagesOnly(false);
      }
    }
  }

  async function deleteChatMessage(id) {
    const { error } = await window.PortalDB.client
      .from('chat_messages')
      .delete()
      .eq('id', id);
    if (error) throw error;
    state.messages = state.messages.filter(function (m) { return String(m.id) !== String(id); });
    if (state.pinnedMessage && String(state.pinnedMessage.id) === String(id)) {
      state.pinnedMessage = null;
    }
  }

  async function updateChatMessage(id, newBodyText, existingRef) {
    if (!supportsPinEditCols) {
      throw new Error('Executa "supabase/sql/fase7_chat_v27.sql" no Supabase para ativar edição de mensagens.');
    }
    const encoded = encodeChatBody(newBodyText, existingRef);
    if (!encoded) throw new Error('A mensagem não pode ficar vazia.');
    const { data, error } = await window.PortalDB.client
      .from('chat_messages')
      .update({ body: encoded })
      .eq('id', id)
      .select(getChatSelect())
      .single();
    if (error) {
      if (/edited_at|is_pinned|policy|permission/i.test(error.message || '')) {
        throw new Error('Executa "supabase/sql/fase7_chat_v27.sql" no Supabase para ativar edição.');
      }
      throw error;
    }
    if (data) {
      state.messages = state.messages.map(function (m) { return String(m.id) === String(data.id) ? data : m; });
      if (state.pinnedMessage && String(state.pinnedMessage.id) === String(data.id)) {
        state.pinnedMessage = data;
      }
    }
    return data;
  }

  async function togglePinChatMessage(id, nextPinned) {
    if (!supportsPinEditCols) {
      throw new Error('Executa "supabase/sql/fase7_chat_v27.sql" no Supabase para fixar mensagens.');
    }
    const client = window.PortalDB.client;
    if (nextPinned) {
      await client.from('chat_messages').update({ is_pinned: false }).eq('is_pinned', true);
    }
    const { data, error } = await client
      .from('chat_messages')
      .update({ is_pinned: Boolean(nextPinned) })
      .eq('id', id)
      .select(getChatSelect())
      .single();
    if (error) throw error;
    state.messages = state.messages.map(function (m) {
      if (String(m.id) === String(id)) return data || Object.assign({}, m, { is_pinned: Boolean(nextPinned) });
      return nextPinned ? Object.assign({}, m, { is_pinned: false }) : m;
    });
    state.pinnedMessage = nextPinned ? (data || state.messages.find(function (m) { return String(m.id) === String(id); }) || null) : null;
    state.pinnedExpanded = false;
    return data;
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
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_messages' }, function (payload) {
          const row = payload && payload.new;
          if (!row) return;
          let pinChanged = false;
          state.messages = state.messages.map(function (m) {
            if (String(m.id) === String(row.id)) {
              if (Boolean(m.is_pinned) !== Boolean(row.is_pinned)) pinChanged = true;
              return row;
            }
            return m;
          });
          if (row.is_pinned) {
            if (!state.pinnedMessage || String(state.pinnedMessage.id) !== String(row.id) || state.pinnedMessage.body !== row.body) {
              state.pinnedMessage = row;
              pinChanged = true;
            }
          } else if (state.pinnedMessage && String(state.pinnedMessage.id) === String(row.id)) {
            state.pinnedMessage = null;
            pinChanged = true;
          }
          if (state.chatMode === 'open' || state.chatMode === 'expanded') {
            if (pinChanged) renderChatDock(false);
            else renderChatMessagesOnly(false);
          }
        })
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'chat_messages' }, function (payload) {
          const oldId = payload && payload.old && payload.old.id;
          if (!oldId) return;
          state.messages = state.messages.filter(function (m) { return String(m.id) !== String(oldId); });
          let pinCleared = false;
          if (state.pinnedMessage && String(state.pinnedMessage.id) === String(oldId)) {
            state.pinnedMessage = null;
            state.pinnedExpanded = false;
            pinCleared = true;
          }
          if (state.chatMode === 'open' || state.chatMode === 'expanded') {
            if (pinCleared) renderChatDock(false);
            else renderChatMessagesOnly(false);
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
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_reactions' }, function (payload) {
          const row = payload && payload.new;
          if (!row) return;
          const dup = state.reactions.some(function (r) {
            return Number(r.message_id) === Number(row.message_id) && r.user_id === row.user_id && r.emoji === row.emoji;
          });
          if (!dup) {
            state.reactions.push(row);
            if (state.chatMode === 'open' || state.chatMode === 'expanded') renderChatMessagesOnly(false);
          }
        })
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'chat_reactions' }, function (payload) {
          const oldR = payload && payload.old;
          if (!oldR) return;
          state.reactions = state.reactions.filter(function (r) {
            return !(Number(r.message_id) === Number(oldR.message_id) && r.user_id === oldR.user_id && r.emoji === oldR.emoji);
          });
          if (state.chatMode === 'open' || state.chatMode === 'expanded') renderChatMessagesOnly(false);
        })
        .subscribe(function (status) {
          state.realtimeSubscribed = (status === 'SUBSCRIBED');
          ensurePollTimer();
        });
    } catch (e) {
      console.warn('Realtime indisponível:', e.message);
    }
  }

  function extractOnlineUsersFromChannel(ch) {
    if (!ch || typeof ch.presenceState !== 'function') return [];
    const raw = ch.presenceState() || {};
    const byUid = new Map();
    Object.keys(raw).forEach(function (key) {
      const list = Array.isArray(raw[key]) ? raw[key] : [];
      for (let i = 0; i < list.length; i++) {
        const entry = list[i];
        if (!entry || !entry.user_id) continue;
        const prev = byUid.get(entry.user_id);
        if (!prev || (entry.updated_at || 0) >= (prev.updated_at || 0)) {
          byUid.set(entry.user_id, entry);
        }
      }
    });
    return Array.from(byUid.values()).sort(function (a, b) {
      return String(a.name || '').localeCompare(String(b.name || ''), 'pt');
    });
  }

  function buildPresenceStripHtml() {
    const list = Array.isArray(state.onlineUsers) ? state.onlineUsers : [];
    if (list.length === 0) return '';
    const countLabel = list.length === 1 ? '1 online' : `${list.length} online`;
    const namesHtml = list.slice(0, 6).map(function (u) {
      const tag = u.course_sigla ? ` (${u.course_sigla})` : '';
      return escapeHtml(`${u.name || 'Colega'}${tag}`);
    }).join(', ');
    const extra = list.length > 6 ? ` +${list.length - 6}` : '';
    return `<div id="chat-presence-strip" class="chat-presence-strip" title="${escapeHtml(list.map(function (u) { return (u.name || 'Colega') + (u.course_sigla ? ' · ' + u.course_sigla : ''); }).join(' | '))}"><span class="presence-dot" aria-hidden="true"></span><span class="chat-presence-text"><strong>${countLabel}</strong> · ${namesHtml}${extra}</span></div>`;
  }

  function refreshPresenceUI() {
    if (chatDockEl && (state.chatMode === 'open' || state.chatMode === 'expanded')) {
      const strip = chatDockEl.querySelector('#chat-presence-strip');
      const html = buildPresenceStripHtml();
      if (strip) {
        if (html) strip.outerHTML = html;
        else strip.remove();
      } else if (html) {
        const hdr = chatDockEl.querySelector('#chat-win-header');
        if (hdr) hdr.insertAdjacentHTML('afterend', html);
      }
    }
    if (state.ctx && typeof state.ctx.onPresenceChange === 'function') {
      try { state.ctx.onPresenceChange(state.onlineUsers.slice()); } catch (e) {}
    }
  }

  function trackPresenceNow() {
    if (!state.presenceChannel || !state.presenceSubscribed || !state.ctx || !state.ctx.userId) return;
    const prof = state.ctx.currentProfile || {};
    const m = state.presenceMeta || {};
    state.presenceChannel.track({
      user_id: state.ctx.userId,
      name: prof.display_name || prof.username || 'Estudante',
      screen: m.screen || 'hub',
      course_id: m.courseId || null,
      course_sigla: m.courseSigla || null,
      section: m.section || null,
      updated_at: Date.now(),
    }).catch(function () {});
  }

  function subscribePresence() {
    if (!window.PortalDB || !state.ctx || !state.ctx.userId || state.presenceChannel) return;
    try {
      const client = window.PortalDB.client;
      state.presenceChannel = client.channel('ltdia-presence-live', {
        config: { presence: { key: state.ctx.userId } },
      });
      state.presenceChannel
        .on('presence', { event: 'sync' }, function () {
          state.onlineUsers = extractOnlineUsersFromChannel(state.presenceChannel);
          refreshPresenceUI();
        })
        .subscribe(function (status) {
          state.presenceSubscribed = (status === 'SUBSCRIBED');
          if (state.presenceSubscribed) {
            trackPresenceNow();
          }
        });
    } catch (e) {
      console.warn('Presence indisponível:', e && e.message ? e.message : e);
    }
  }

  function updatePresence(patch) {
    state.presenceMeta = Object.assign({}, state.presenceMeta, patch || {});
    trackPresenceNow();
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

    // Fechar picker de reações e Novidades ao clicar fora (o Mini-Chat permanece aberto)
    document.addEventListener('click', function (e) {
      if (state.reactPickerMsgId) {
        const tgt = e.target && e.target.nodeType === 1 ? e.target : (e.target && e.target.parentElement);
        if (!tgt || (!tgt.closest('.chat-react-picker') && !tgt.closest('[data-chat-react-open]'))) {
          state.reactPickerMsgId = null;
          renderChatMessagesOnly(false);
        }
      }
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
        if (state.reactPickerMsgId) {
          state.reactPickerMsgId = null;
          renderChatMessagesOnly(false);
        } else if (state.pickerOpen) {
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
        k: row.getAttribute('data-ref-kind') || undefined,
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
    let prevMsg = null;
    for (let i = 0; i < state.messages.length; i++) {
      const m = state.messages[i];
      const day = formatDayLabel(m.created_at);
      const isNewDay = Boolean(day && day !== lastDay);
      if (isNewDay) {
        lastDay = day;
        html += `<div class="chat-day-divider"><span>${escapeHtml(day)}</span></div>`;
      }

      const showUnreadHere = Boolean(state.unreadDividerBeforeId && String(m.id) === String(state.unreadDividerBeforeId));
      if (showUnreadHere) {
        html += '<div id="chat-unread-divider" class="chat-unread-divider"><span>Novas mensagens</span></div>';
      }

      const sameAuthorAsPrev = Boolean(
        prevMsg &&
        !isNewDay &&
        !showUnreadHere &&
        !m.reply_to_id &&
        ((prevMsg.user_id && m.user_id && prevMsg.user_id === m.user_id) ||
          (!prevMsg.user_id && !m.user_id && normName(prevMsg.author_name) === normName(m.author_name)))
      );
      const prevMs = prevMsg ? (new Date(prevMsg.created_at).getTime() || 0) : 0;
      const curMs = new Date(m.created_at).getTime() || 0;
      const isGrouped = Boolean(sameAuthorAsPrev && curMs >= prevMs && (curMs - prevMs) <= 5 * 60 * 1000);
      prevMsg = m;

      const isMe = Boolean(uid && m.user_id === uid);
      const canDel = Boolean(isMe || isAdmin);
      const canEdit = Boolean(isMe && supportsPinEditCols);
      const canPin = Boolean(isAdmin && supportsPinEditCols);
      const isEditingHere = String(state.editingMsgId || '') === String(m.id);
      const prof = resolveProfile(m.author_name, m.user_id);
      const parsed = parseChatBody(m.body);
      const formatted = parsed.text ? formatChatText(parsed.text) : { html: '', mentionedMe: false };
      const isMentioned = Boolean(!isMe && formatted.mentionedMe);

      const msgReacts = state.reactions.filter(function (r) { return Number(r.message_id) === Number(m.id); });
      const reactCounts = new Map();
      for (let ri = 0; ri < msgReacts.length; ri++) {
        const em = msgReacts[ri].emoji;
        if (!reactCounts.has(em)) reactCounts.set(em, { count: 0, mine: false });
        const entry = reactCounts.get(em);
        entry.count += 1;
        if (uid && msgReacts[ri].user_id === uid) entry.mine = true;
      }
      const reactPillsHtml = reactCounts.size > 0
        ? `<div class="chat-reactions-row">${Array.from(reactCounts.entries()).map(function (kv) {
            return `<button type="button" class="chat-react-pill ${kv[1].mine ? 'is-mine' : ''}" data-react-msg="${escapeHtml(m.id)}" data-react-emoji="${escapeHtml(kv[0])}">${escapeHtml(kv[0])} <span>${kv[1].count}</span></button>`;
          }).join('')}</div>`
        : '';
      const pickerOpenHere = String(state.reactPickerMsgId || '') === String(m.id);
      const reactPickerHtml = pickerOpenHere
        ? `<div class="chat-react-picker">${REACTION_EMOJIS.map(function (em) {
            return `<button type="button" class="chat-react-opt" data-react-msg="${escapeHtml(m.id)}" data-react-emoji="${em}" aria-label="Reagir com ${em}">${em}</button>`;
          }).join('')}</div>`
        : '';
      const replyExcerpt = (parsed.text || (parsed.refs[0] ? `📎 ${parsed.refs[0].n}` : '')).replace(/[\r\n]+/g, ' ').trim();
      const replyQuoteHtml = m.reply_to_id
        ? `<button type="button" class="chat-reply-quote" data-jump-msg="${escapeHtml(m.reply_to_id)}"><strong>↩ ${escapeHtml(m.reply_author || 'Mensagem')}</strong><span>${escapeHtml(m.reply_excerpt || '...')}</span></button>`
        : '';

      const avatarSlot = isGrouped
        ? '<span class="chat-avatar-spacer" aria-hidden="true"></span>'
        : buildAvatarHtml(prof, 'profile-avatar-xs');

      const bodyHtml = isEditingHere
        ? `<div class="chat-edit-box">
             <textarea class="control-input chat-edit-input" data-chat-edit-input="${escapeHtml(m.id)}" rows="2" maxlength="900">${escapeHtml(parsed.text)}</textarea>
             <div class="chat-edit-actions">
               <button type="button" class="btn btn-ghost btn-xs" data-chat-edit-cancel="1">Cancelar</button>
               <button type="button" class="btn btn-primary btn-xs" data-chat-edit-save="${escapeHtml(m.id)}">Guardar</button>
             </div>
           </div>`
        : (formatted.html ? `<div class="chat-bubble-body">${formatted.html}</div>` : '');

      html += `
        <div class="chat-msg ${isMe ? 'is-me' : ''} ${isGrouped ? 'is-grouped' : ''} ${isMentioned ? 'is-mentioned' : ''}" data-msg-id="${escapeHtml(m.id)}">
          ${!isMe ? avatarSlot : ''}
          <div class="chat-bubble">
            <div class="chat-bubble-head">
              ${isGrouped ? '' : `<strong>${escapeHtml(m.author_name)}</strong>`}
              <span class="comm-time">${escapeHtml(formatTimeHm(m.created_at))}</span>
              ${m.edited_at ? '<span class="chat-edited-tag">(editada)</span>' : ''}
              <span class="chat-bubble-actions">
                <button type="button" class="chat-action-btn" data-chat-reply="${escapeHtml(m.id)}" data-reply-author="${escapeHtml(m.author_name)}" data-reply-excerpt="${escapeHtml(replyExcerpt.slice(0, 100))}" title="Responder" aria-label="Responder">↩</button>
                ${supportsReactionsTable ? `<button type="button" class="chat-action-btn" data-chat-react-open="${escapeHtml(m.id)}" title="Reagir" aria-label="Reagir">☺</button>` : ''}
                ${canEdit ? `<button type="button" class="chat-action-btn" data-chat-edit="${escapeHtml(m.id)}" title="Editar mensagem" aria-label="Editar mensagem">✎</button>` : ''}
                ${canPin ? `<button type="button" class="chat-action-btn ${m.is_pinned ? 'is-pinned' : ''}" data-chat-pin="${escapeHtml(m.id)}" data-pinned-now="${m.is_pinned ? '1' : '0'}" title="${m.is_pinned ? 'Desafixar mensagem' : 'Fixar no topo do Chat'}" aria-label="${m.is_pinned ? 'Desafixar mensagem' : 'Fixar mensagem'}">📌</button>` : ''}
                ${canDel ? `<button type="button" class="chat-action-btn is-danger" data-chat-del="${escapeHtml(m.id)}" title="Apagar mensagem" aria-label="Apagar mensagem">✕</button>` : ''}
              </span>
            </div>
            ${replyQuoteHtml}
            ${bodyHtml}
            ${parsed.refs.length ? `<div class="chat-ref-stack">${parsed.refs.map(buildRefCardHtml).join('')}</div>` : ''}
            ${reactPillsHtml}
            ${reactPickerHtml}
          </div>
          ${isMe ? avatarSlot : ''}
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

        ${buildPresenceStripHtml()}

        <div class="chat-drop-hint" aria-hidden="true">📎 Solta aqui para anexar ao Chat</div>

        ${(function () {
          const pm = state.pinnedMessage;
          if (!pm) return '';
          const parsedPin = parseChatBody(pm.body);
          const pinText = parsedPin.text || (parsedPin.refs[0] ? `📎 ${parsedPin.refs[0].n}` : '');
          const isAdminPin = Boolean(state.ctx && state.ctx.currentProfile && state.ctx.currentProfile.role === 'admin');
          return `
            <div class="chat-pinned-bar ${state.pinnedExpanded ? 'is-expanded' : ''}" id="chat-pinned-bar">
              <button type="button" class="chat-pinned-main" id="chat-pinned-toggle" title="Clica para expandir/recolher ou ver a mensagem fixada">
                <span class="chat-pinned-label">📌 Fixado · ${escapeHtml(pm.author_name)}</span>
                <span class="chat-pinned-text">${escapeHtml(pinText)}</span>
              </button>
              <div class="chat-pinned-controls">
                <button type="button" class="chat-ctrl-btn" id="chat-pinned-jump" data-jump-pin="${escapeHtml(pm.id)}" title="Ir para a mensagem" aria-label="Ir para a mensagem">↓</button>
                ${isAdminPin ? `<button type="button" class="chat-ctrl-btn" id="chat-pinned-unpin" data-unpin-id="${escapeHtml(pm.id)}" title="Desafixar mensagem" aria-label="Desafixar">✕</button>` : ''}
              </div>
            </div>
          `;
        })()}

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

        ${state.replyingTo ? `
          <div class="chat-replying-bar">
            <div class="chat-replying-copy">
              <strong>↩ A responder a ${escapeHtml(state.replyingTo.author)}</strong>
              <span>${escapeHtml(state.replyingTo.excerpt || '...')}</span>
            </div>
            <button type="button" id="chat-reply-clear" class="chat-ctrl-btn" title="Cancelar resposta" aria-label="Cancelar resposta">✕</button>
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

        <div id="chat-mention-popup" class="chat-mention-popup hidden" role="listbox" aria-label="Mencionar colega"></div>

        <div id="dock-chat-form" class="chat-win-composer" role="group" aria-label="Enviar mensagem">
          <button type="button" id="chat-attach-btn" class="chat-attach-btn ${state.pickerOpen ? 'active' : ''}" title="Anexar PowerPoint, Resumo, Teste ou Exame (também podes arrastar)" aria-label="Anexar recurso">📎</button>
          <textarea id="dock-chat-input" rows="1" class="control-input chat-win-input" maxlength="1000" placeholder="${state.pendingAttachment ? 'Adiciona uma mensagem (opcional)...' : 'Escreve uma mensagem...'}" autocomplete="off" autocorrect="on" autocapitalize="sentences" enterkeyhint="send" inputmode="text" data-lpignore="true" data-1p-ignore="true" data-form-type="other"></textarea>
          <button id="dock-chat-send" type="button" class="btn btn-primary btn-sm chat-send-btn" title="Enviar" aria-label="Enviar" ${state.sending ? 'disabled' : ''}>➤</button>
        </div>
      </div>
    `;

    const msgBox = chatDockEl.querySelector('#dock-chat-messages');
    if (msgBox && scrollToBottom) {
      const unreadDiv = msgBox.querySelector('#chat-unread-divider');
      if (unreadDiv) {
        unreadDiv.scrollIntoView({ block: 'center' });
      } else {
        msgBox.scrollTop = msgBox.scrollHeight;
      }
    }

    const pinnedToggleBtn = chatDockEl.querySelector('#chat-pinned-toggle');
    if (pinnedToggleBtn) {
      pinnedToggleBtn.addEventListener('click', function () {
        state.pinnedExpanded = !state.pinnedExpanded;
        const bar = chatDockEl.querySelector('#chat-pinned-bar');
        if (bar) bar.classList.toggle('is-expanded', state.pinnedExpanded);
      });
    }

    const pinnedJumpBtn = chatDockEl.querySelector('#chat-pinned-jump');
    if (pinnedJumpBtn && msgBox) {
      pinnedJumpBtn.addEventListener('click', function () {
        const pid = pinnedJumpBtn.getAttribute('data-jump-pin');
        const targetEl = msgBox.querySelector(`.chat-msg[data-msg-id="${CSS.escape ? CSS.escape(pid) : pid}"]`);
        if (targetEl) {
          targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          targetEl.classList.remove('is-jump-highlight');
          void targetEl.offsetWidth;
          targetEl.classList.add('is-jump-highlight');
          setTimeout(function () { targetEl.classList.remove('is-jump-highlight'); }, 2100);
        } else if (state.ctx && state.ctx.showToast) {
          state.ctx.showToast('A mensagem fixada é anterior ao histórico carregado.');
        }
      });
    }

    const pinnedUnpinBtn = chatDockEl.querySelector('#chat-pinned-unpin');
    if (pinnedUnpinBtn) {
      pinnedUnpinBtn.addEventListener('click', async function () {
        const pid = pinnedUnpinBtn.getAttribute('data-unpin-id');
        try {
          await togglePinChatMessage(pid, false);
          renderChatDock(false);
          if (state.ctx && state.ctx.showToast) state.ctx.showToast('Mensagem desafixada ✓');
        } catch (err) {
          if (state.ctx && state.ctx.showToast) state.ctx.showToast(err.message || 'Erro ao desafixar.');
        }
      });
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

    const clearReplyBtn = chatDockEl.querySelector('#chat-reply-clear');
    if (clearReplyBtn) {
      clearReplyBtn.addEventListener('click', function () {
        state.replyingTo = null;
        renderChatDock(false);
      });
    }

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

      const jumpBtn = e.target.closest('[data-jump-msg]');
      if (jumpBtn) {
        const targetId = jumpBtn.getAttribute('data-jump-msg');
        const targetEl = msgBox.querySelector(`.chat-msg[data-msg-id="${CSS.escape ? CSS.escape(targetId) : targetId}"]`);
        if (targetEl) {
          targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          targetEl.classList.remove('is-jump-highlight');
          void targetEl.offsetWidth;
          targetEl.classList.add('is-jump-highlight');
          setTimeout(function () { targetEl.classList.remove('is-jump-highlight'); }, 2100);
        }
        return;
      }

      const replyBtn = e.target.closest('[data-chat-reply]');
      if (replyBtn) {
        state.replyingTo = {
          id: Number(replyBtn.getAttribute('data-chat-reply')),
          author: replyBtn.getAttribute('data-reply-author') || 'Colega',
          excerpt: replyBtn.getAttribute('data-reply-excerpt') || '',
        };
        state.reactPickerMsgId = null;
        renderChatDock(false);
        const inp = chatDockEl && chatDockEl.querySelector('#dock-chat-input');
        if (inp) inp.focus();
        return;
      }

      const openReactBtn = e.target.closest('[data-chat-react-open]');
      if (openReactBtn) {
        const mid = openReactBtn.getAttribute('data-chat-react-open');
        state.reactPickerMsgId = String(state.reactPickerMsgId || '') === String(mid) ? null : mid;
        renderChatMessagesOnly(false);
        return;
      }

      const reactBtn = e.target.closest('[data-react-msg][data-react-emoji]');
      if (reactBtn) {
        const mid = reactBtn.getAttribute('data-react-msg');
        const em = reactBtn.getAttribute('data-react-emoji');
        state.reactPickerMsgId = null;
        await toggleChatReaction(mid, em);
        return;
      }

      const editBtn = e.target.closest('[data-chat-edit]');
      if (editBtn) {
        state.editingMsgId = editBtn.getAttribute('data-chat-edit');
        state.reactPickerMsgId = null;
        renderChatMessagesOnly(false);
        const edInp = msgBox.querySelector('[data-chat-edit-input]');
        if (edInp) {
          edInp.focus();
          edInp.setSelectionRange(edInp.value.length, edInp.value.length);
        }
        return;
      }

      if (e.target.closest('[data-chat-edit-cancel]')) {
        state.editingMsgId = null;
        renderChatMessagesOnly(false);
        return;
      }

      const saveEditBtn = e.target.closest('[data-chat-edit-save]');
      if (saveEditBtn) {
        const mid = saveEditBtn.getAttribute('data-chat-edit-save');
        const edInp = msgBox.querySelector(`[data-chat-edit-input="${CSS.escape ? CSS.escape(mid) : mid}"]`);
        const origMsg = state.messages.find(function (x) { return String(x.id) === String(mid); });
        if (!edInp || !origMsg) return;
        const parsedOrig = parseChatBody(origMsg.body);
        const newText = edInp.value.trim();
        if (!newText && parsedOrig.refs.length === 0) {
          if (state.ctx && state.ctx.showToast) state.ctx.showToast('A mensagem não pode ficar vazia.');
          return;
        }
        saveEditBtn.disabled = true;
        try {
          await updateChatMessage(mid, newText, parsedOrig.refs[0] || null);
          state.editingMsgId = null;
          renderChatDock(false);
          if (state.ctx && state.ctx.showToast) state.ctx.showToast('Mensagem editada ✓');
        } catch (err) {
          saveEditBtn.disabled = false;
          if (state.ctx && state.ctx.showToast) state.ctx.showToast(err.message || 'Erro ao editar mensagem.');
        }
        return;
      }

      const pinBtn = e.target.closest('[data-chat-pin]');
      if (pinBtn) {
        const mid = pinBtn.getAttribute('data-chat-pin');
        const alreadyPinned = pinBtn.getAttribute('data-pinned-now') === '1';
        try {
          await togglePinChatMessage(mid, !alreadyPinned);
          renderChatDock(false);
          if (state.ctx && state.ctx.showToast) state.ctx.showToast(alreadyPinned ? 'Mensagem desafixada ✓' : 'Mensagem fixada no topo do Chat 📌');
        } catch (err) {
          if (state.ctx && state.ctx.showToast) state.ctx.showToast(err.message || 'Erro ao fixar mensagem.');
        }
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
      const edInp = e.target && e.target.closest && e.target.closest('[data-chat-edit-input]');
      if (edInp) {
        if (e.key === 'Escape') {
          e.preventDefault();
          state.editingMsgId = null;
          renderChatMessagesOnly(false);
          return;
        }
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
          e.preventDefault();
          const mid = edInp.getAttribute('data-chat-edit-input');
          const saveBtn = msgBox.querySelector(`[data-chat-edit-save="${CSS.escape ? CSS.escape(mid) : mid}"]`);
          if (saveBtn) saveBtn.click();
          return;
        }
        return;
      }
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
        const replyToSend = state.replyingTo;
        const hadExtras = Boolean(attachToSend || replyToSend || state.pickerOpen);
        await sendChatMessage(val, attachToSend, replyToSend);
        inputEl.value = '';
        inputEl.style.height = '36px';
        state.pendingAttachment = null;
        state.replyingTo = null;
        state.unreadDividerBeforeId = null;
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

    const mentionPopupEl = chatDockEl.querySelector('#chat-mention-popup');

    function closeMentionPopup() {
      state.mentionState = null;
      if (mentionPopupEl) {
        mentionPopupEl.classList.add('hidden');
        mentionPopupEl.innerHTML = '';
      }
    }

    function applyMentionPick(idx) {
      const ms = state.mentionState;
      if (!ms || !ms.items[idx]) return;
      const chosen = ms.items[idx];
      const handle = chosen.username || chosen.display_name || '';
      const before = inputEl.value.slice(0, ms.start);
      const caret = typeof inputEl.selectionStart === 'number' ? inputEl.selectionStart : inputEl.value.length;
      const after = inputEl.value.slice(caret);
      const inserted = `@${handle} `;
      inputEl.value = before + inserted + after;
      const nextPos = before.length + inserted.length;
      try { inputEl.setSelectionRange(nextPos, nextPos); } catch (e) {}
      closeMentionPopup();
      autoGrowInput();
      inputEl.focus();
    }

    function renderMentionPopup() {
      const ms = state.mentionState;
      if (!mentionPopupEl || !ms || ms.items.length === 0) {
        closeMentionPopup();
        return;
      }
      mentionPopupEl.innerHTML = ms.items.map(function (p, i) {
        return `
          <button type="button" class="chat-mention-opt ${i === ms.index ? 'is-selected' : ''}" data-mention-idx="${i}">
            ${buildAvatarHtml(p, 'profile-avatar-xs')}
            <span class="chat-mention-opt-name">${escapeHtml(p.display_name)}</span>
            <span class="chat-mention-opt-handle">@${escapeHtml(p.username)}</span>
          </button>
        `;
      }).join('');
      mentionPopupEl.classList.remove('hidden');
    }

    function updateMentionFromCursor() {
      const caret = typeof inputEl.selectionStart === 'number' ? inputEl.selectionStart : inputEl.value.length;
      const before = inputEl.value.slice(0, caret);
      const m = before.match(/(?:^|[\s(])@([a-zA-Z0-9._\u00C0-\u024F-]{0,30})$/);
      if (!m) {
        closeMentionPopup();
        return;
      }
      const q = normName(m[1]);
      const start = caret - m[1].length - 1;
      const matches = getKnownProfilesList().filter(function (p) {
        if (!q) return true;
        return normName(p.username).includes(q) || normName(p.display_name).includes(q);
      }).slice(0, 6);
      if (matches.length === 0) {
        closeMentionPopup();
        return;
      }
      state.mentionState = { start, query: q, items: matches, index: 0 };
      renderMentionPopup();
    }

    if (mentionPopupEl) {
      mentionPopupEl.addEventListener('mousedown', function (e) {
        const btn = e.target.closest('[data-mention-idx]');
        if (!btn) return;
        e.preventDefault();
        applyMentionPick(parseInt(btn.getAttribute('data-mention-idx'), 10));
      });
    }

    function autoGrowInput() {
      inputEl.style.height = 'auto';
      inputEl.style.height = Math.min(96, Math.max(36, inputEl.scrollHeight)) + 'px';
    }
    inputEl.addEventListener('input', function () {
      autoGrowInput();
      updateMentionFromCursor();
    });
    autoGrowInput();

    inputEl.addEventListener('keydown', function (e) {
      if (state.mentionState && state.mentionState.items.length > 0) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          state.mentionState.index = (state.mentionState.index + 1) % state.mentionState.items.length;
          renderMentionPopup();
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          const len = state.mentionState.items.length;
          state.mentionState.index = (state.mentionState.index - 1 + len) % len;
          renderMentionPopup();
          return;
        }
        if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey && !e.isComposing)) {
          e.preventDefault();
          applyMentionPick(state.mentionState.index);
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          closeMentionPopup();
          return;
        }
      }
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
      state.editingMsgId = null;
      state.mentionState = null;
      if (nextMode === 'closed') state.unreadDividerBeforeId = null;
    }
    const wasHidden = state.chatMode === 'closed' || state.chatMode === 'minimized';
    state.chatMode = nextMode;
    safeSet(CHAT_STATE_KEY, nextMode);
    if (nextMode === 'open' || nextMode === 'expanded') {
      if (wasHidden) {
        const uidNow = state.ctx && state.ctx.userId;
        const seenChat = readSeenTs(SEEN_CHAT_KEY);
        const seenMs = seenChat ? (new Date(seenChat).getTime() || 0) : 0;
        const firstUnread = seenMs > 0
          ? state.messages.find(function (m) {
              return (!uidNow || m.user_id !== uidNow) && (new Date(m.created_at).getTime() || 0) > seenMs;
            })
          : null;
        state.unreadDividerBeforeId = firstUnread ? firstUnread.id : null;
      }
      markChatRead();
      pollIncremental();
    }
    renderChatDock(true);
    if (wasHidden && (nextMode === 'open' || nextMode === 'expanded') && chatDockEl) {
      chatDockEl.classList.add('is-chat-entering');
      if (chatDockEl._enterAnimTimer) clearTimeout(chatDockEl._enterAnimTimer);
      chatDockEl._enterAnimTimer = setTimeout(function () {
        if (chatDockEl) chatDockEl.classList.remove('is-chat-entering');
      }, 360);
    }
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
      subscribePresence();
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
    if (state.presenceChannel && window.PortalDB) {
      try { window.PortalDB.client.removeChannel(state.presenceChannel); } catch (e) {}
    }
    state.presenceChannel = null;
    state.presenceSubscribed = false;
    state.onlineUsers = [];
    if (state.pollTimer) {
      clearInterval(state.pollTimer);
      state.pollTimer = null;
    }
    if (state.timeTickTimer) {
      clearInterval(state.timeTickTimer);
      state.timeTickTimer = null;
    }
    state.realtimeSubscribed = false;
    state.channel = null;
    state.ctx = null;
    state.feed = [];
    state.messages = [];
    state.reactions = [];
    state.pinnedMessage = null;
    state.pinnedExpanded = false;
    state.replyingTo = null;
    state.editingMsgId = null;
    state.unreadDividerBeforeId = null;
    state.mentionState = null;
    state.reactPickerMsgId = null;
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
    updatePresence,
    getOnlineUsers: function () { return state.onlineUsers.slice(); },
    attachRefToChat,
    logActivity,
    fetchAll,
  };
})();
