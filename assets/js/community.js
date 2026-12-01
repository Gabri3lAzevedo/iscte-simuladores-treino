(function () {
  'use strict';

  const SEEN_FEED_KEY = 'portal_last_seen_feed';
  const SEEN_CHAT_KEY = 'portal_last_seen_chat';
  const LAST_TAB_KEY = 'portal_community_tab';

  const state = {
    activeTab: 'feed', // 'feed' | 'chat'
    feedFilter: 'all', // 'all' | 'powerpoint' | 'resumos' | 'testes' | 'ideia' | 'aviso'
    feed: [],
    messages: [],
    loaded: false,
    unreadFeed: 0,
    unreadChat: 0,
    channel: null,
    isOpen: false,
    ctx: null,
    container: null,
    sending: false,
    postingNotice: false,
  };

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

    if (state.ctx && typeof state.ctx.onUnreadChange === 'function') {
      state.ctx.onUnreadChange(state.unreadFeed + state.unreadChat, state.unreadFeed, state.unreadChat);
    }
  }

  function markCurrentTabSeen() {
    const nowIso = new Date().toISOString();
    if (state.activeTab === 'feed') {
      safeSet(SEEN_FEED_KEY, nowIso);
    } else if (state.activeTab === 'chat') {
      safeSet(SEEN_CHAT_KEY, nowIso);
    }
    recomputeUnread();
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
    state.loaded = true;
    recomputeUnread();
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
        recomputeUnread();
        if (state.isOpen) render();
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
    }
    markCurrentTabSeen();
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
          }
          if (state.isOpen && state.activeTab === 'chat') {
            markCurrentTabSeen();
            render(true);
          } else {
            recomputeUnread();
            if (state.isOpen) render(false);
          }
        })
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'chat_messages' }, function (payload) {
          const oldId = payload && payload.old && payload.old.id;
          if (!oldId) return;
          state.messages = state.messages.filter(function (m) { return m.id !== oldId; });
          if (state.isOpen) render(false);
        })
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'activity_feed' }, function (payload) {
          const row = payload && payload.new;
          if (!row) return;
          if (!state.feed.some(function (x) { return x.id === row.id; })) {
            state.feed.unshift(row);
            if (state.feed.length > 80) state.feed.length = 80;
          }
          if (state.isOpen && state.activeTab === 'feed') {
            markCurrentTabSeen();
            render(false);
          } else {
            recomputeUnread();
            if (state.isOpen) render(false);
          }
        })
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'activity_feed' }, function (payload) {
          const oldId = payload && payload.old && payload.old.id;
          if (!oldId) return;
          state.feed = state.feed.filter(function (x) { return x.id !== oldId; });
          if (state.isOpen) render(false);
        })
        .subscribe();
    } catch (e) {
      console.warn('Realtime indisponível:', e.message);
    }
  }

  function disconnect() {
    if (state.channel && window.PortalDB) {
      try { window.PortalDB.client.removeChannel(state.channel); } catch (e) {}
    }
    state.channel = null;
    state.feed = [];
    state.messages = [];
    state.loaded = false;
    state.unreadFeed = 0;
    state.unreadChat = 0;
    state.isOpen = false;
  }

  async function initSession(ctx) {
    state.ctx = ctx;
    const savedTab = safeGet(LAST_TAB_KEY);
    if (savedTab === 'feed' || savedTab === 'chat') state.activeTab = savedTab;
    try {
      await fetchAll();
      subscribeRealtime();
    } catch (e) {
      console.warn('Comunidade ainda não inicializada:', e.message);
    }
  }

  function updateContext(patch) {
    state.ctx = Object.assign({}, state.ctx || {}, patch || {});
    if (state.isOpen) render(false);
  }

  function renderFeedHtml() {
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
      { id: 'powerpoint', label: 'PowerPoints' },
      { id: 'resumos', label: 'Resumos' },
      { id: 'testes', label: 'Testes + Exames' },
      { id: 'ideia', label: 'Ideias' },
      { id: 'aviso', label: 'Avisos' },
    ];

    return `
      <div class="comm-feed-wrap">
        <div class="comm-filter-row">
          <div class="comm-filter-pills">
            ${filters.map(function (f) {
              return `<button type="button" class="comm-pill ${state.feedFilter === f.id ? 'active' : ''}" data-feed-filter="${f.id}">${f.label}</button>`;
            }).join('')}
          </div>
          ${isAdmin ? `<button type="button" id="comm-toggle-notice" class="btn btn-outline btn-xs">📢 Novo aviso</button>` : ''}
        </div>

        ${isAdmin && state.postingNotice ? `
          <form id="comm-notice-form" class="comm-notice-form">
            <input id="comm-notice-input" type="text" class="control-input" maxlength="260" placeholder="Escreve um aviso rápido para a turma (ex.: Teste de MAT adiado para sexta)..." required>
            <div class="comm-notice-actions">
              <button type="button" id="comm-notice-cancel" class="btn btn-ghost btn-xs">Cancelar</button>
              <button type="submit" class="btn btn-primary btn-xs">Publicar aviso</button>
            </div>
          </form>
        ` : ''}

        ${filtered.length === 0 ? `
          <div class="empty-state comm-empty">
            <p>Ainda não há novidades nesta categoria. Assim que alguém carregar PowerPoints, Resumos ou Testes + Exames, aparece aqui automaticamente.</p>
          </div>
        ` : `
          <div class="comm-feed-list">
            ${filtered.map(function (it) {
              const meta = getActionMeta(it.action_type);
              const prof = resolveProfile(it.author_name, it.user_id);
              const canOpen = Boolean(it.course_id && it.section);
              const canDel = Boolean(isAdmin || (uid && it.user_id && uid === it.user_id));
              return `
                <article class="comm-feed-item ${it.action_type === 'aviso' ? 'is-notice' : ''}">
                  ${buildAvatarHtml(prof, 'profile-avatar-sm')}
                  <div class="comm-feed-main">
                    <div class="comm-feed-top">
                      <span class="badge ${meta.badgeCls}">${meta.icon} ${meta.label}</span>
                      ${it.course_sigla ? `<span class="comm-course-tag">${escapeHtml(it.course_sigla)}</span>` : ''}
                      <span class="comm-time">${escapeHtml(formatRelativeTime(it.created_at))}</span>
                    </div>
                    <p class="comm-feed-summary">${escapeHtml(it.summary)}</p>
                  </div>
                  <div class="comm-feed-actions">
                    ${canOpen ? `<button type="button" class="btn btn-outline btn-xs" data-feed-open-course="${escapeHtml(it.course_id)}" data-feed-open-section="${escapeHtml(it.section)}">Abrir &rarr;</button>` : ''}
                    ${canDel ? `<button type="button" class="icon-btn icon-btn-subtle comm-del-btn" data-feed-del="${escapeHtml(it.id)}" title="Remover novidade" aria-label="Remover novidade">✕</button>` : ''}
                  </div>
                </article>
              `;
            }).join('')}
          </div>
        `}
      </div>
    `;
  }

  function renderChatHtml() {
    const ctx = state.ctx || {};
    const uid = ctx.userId;
    const isAdmin = Boolean(ctx.currentProfile && ctx.currentProfile.role === 'admin');

    let listHtml = '';
    if (state.messages.length === 0) {
      listHtml = `
        <div class="empty-state comm-empty">
          <p>O chat da turma está vazio. Envia a primeira mensagem para combinar resumos, tirar dúvidas ou sugerir ideias!</p>
        </div>
      `;
    } else {
      let lastDay = '';
      for (let i = 0; i < state.messages.length; i++) {
        const m = state.messages[i];
        const day = formatDayLabel(m.created_at);
        if (day && day !== lastDay) {
          lastDay = day;
          listHtml += `<div class="chat-day-divider"><span>${escapeHtml(day)}</span></div>`;
        }
        const isMe = Boolean(uid && m.user_id === uid);
        const canDel = Boolean(isMe || isAdmin);
        const prof = resolveProfile(m.author_name, m.user_id);
        listHtml += `
          <div class="chat-msg ${isMe ? 'is-me' : ''}">
            ${!isMe ? buildAvatarHtml(prof, 'profile-avatar-sm') : ''}
            <div class="chat-bubble">
              <div class="chat-bubble-head">
                <strong>${escapeHtml(m.author_name)}</strong>
                <span class="comm-time">${escapeHtml(formatTimeHm(m.created_at))}</span>
                ${canDel ? `<button type="button" class="chat-del-btn" data-chat-del="${escapeHtml(m.id)}" title="Apagar mensagem" aria-label="Apagar mensagem">✕</button>` : ''}
              </div>
              <div class="chat-bubble-body">${linkifySafe(m.body)}</div>
            </div>
            ${isMe ? buildAvatarHtml(prof, 'profile-avatar-sm') : ''}
          </div>
        `;
      }
    }

    return `
      <div class="comm-chat-wrap">
        <div id="comm-chat-messages" class="chat-messages-list">${listHtml}</div>
        <form id="comm-chat-form" class="chat-composer">
          <textarea id="comm-chat-input" class="control-input chat-textarea" rows="1" maxlength="1000" placeholder="Escreve uma mensagem para a turma... (Enter envia · Shift+Enter nova linha)" required></textarea>
          <button id="comm-chat-send" type="submit" class="btn btn-primary btn-sm" ${state.sending ? 'disabled' : ''}>${state.sending ? '...' : 'Enviar'}</button>
        </form>
      </div>
    `;
  }

  function render(scrollChatToBottom) {
    if (!state.container) return;
    const prevInput = state.container.querySelector('#comm-chat-input');
    const draft = prevInput ? prevInput.value : '';

    state.container.innerHTML = `
      <div class="comm-shell">
        <div class="comm-tabs-row">
          <div class="comm-tabs" role="tablist">
            <button type="button" role="tab" class="comm-tab-btn ${state.activeTab === 'feed' ? 'active' : ''}" data-comm-tab="feed" aria-selected="${state.activeTab === 'feed'}">
              <span>🔔 Novidades</span>
              ${state.unreadFeed > 0 ? `<span class="comm-tab-badge">${state.unreadFeed}</span>` : ''}
            </button>
            <button type="button" role="tab" class="comm-tab-btn ${state.activeTab === 'chat' ? 'active' : ''}" data-comm-tab="chat" aria-selected="${state.activeTab === 'chat'}">
              <span>💬 Chat da Turma</span>
              ${state.unreadChat > 0 ? `<span class="comm-tab-badge">${state.unreadChat}</span>` : ''}
            </button>
          </div>
          <button type="button" id="comm-refresh-btn" class="icon-btn" title="Atualizar novidades e chat" aria-label="Atualizar">
            <svg class="icon" aria-hidden="true"><use href="#i-refresh"></use></svg>
          </button>
        </div>

        <div class="comm-body">
          ${state.activeTab === 'feed' ? renderFeedHtml() : renderChatHtml()}
        </div>
      </div>
    `;

    const chatBox = state.container.querySelector('#comm-chat-messages');
    if (chatBox && scrollChatToBottom) {
      chatBox.scrollTop = chatBox.scrollHeight;
    }

    const chatInput = state.container.querySelector('#comm-chat-input');
    if (chatInput && draft) {
      chatInput.value = draft;
    }

    bindContainerEvents();
  }

  function bindContainerEvents() {
    if (!state.container) return;

    state.container.onclick = async function (e) {
      const tabBtn = e.target.closest('[data-comm-tab]');
      if (tabBtn) {
        state.activeTab = tabBtn.getAttribute('data-comm-tab');
        safeSet(LAST_TAB_KEY, state.activeTab);
        markCurrentTabSeen();
        render(state.activeTab === 'chat');
        return;
      }

      if (e.target.closest('#comm-refresh-btn')) {
        await fetchAll();
        markCurrentTabSeen();
        render(state.activeTab === 'chat');
        return;
      }

      const filterBtn = e.target.closest('[data-feed-filter]');
      if (filterBtn) {
        state.feedFilter = filterBtn.getAttribute('data-feed-filter');
        render(false);
        return;
      }

      if (e.target.closest('#comm-toggle-notice')) {
        state.postingNotice = !state.postingNotice;
        render(false);
        const inp = state.container.querySelector('#comm-notice-input');
        if (inp) inp.focus();
        return;
      }

      if (e.target.closest('#comm-notice-cancel')) {
        state.postingNotice = false;
        render(false);
        return;
      }

      const openBtn = e.target.closest('[data-feed-open-course]');
      if (openBtn && state.ctx && typeof state.ctx.onNavigateCourse === 'function') {
        const cid = openBtn.getAttribute('data-feed-open-course');
        const sec = openBtn.getAttribute('data-feed-open-section');
        state.ctx.onNavigateCourse(cid, sec);
        return;
      }

      const feedDel = e.target.closest('[data-feed-del]');
      if (feedDel) {
        const id = feedDel.getAttribute('data-feed-del');
        if (!window.confirm('Remover esta entrada das novidades?')) return;
        try {
          await deleteFeedItem(id);
          render(false);
        } catch (err) {
          if (state.ctx && state.ctx.showToast) state.ctx.showToast(err.message || 'Erro ao remover novidade.');
        }
        return;
      }

      const chatDel = e.target.closest('[data-chat-del]');
      if (chatDel) {
        const id = chatDel.getAttribute('data-chat-del');
        if (!window.confirm('Apagar esta mensagem?')) return;
        try {
          await deleteChatMessage(id);
          render(false);
        } catch (err) {
          if (state.ctx && state.ctx.showToast) state.ctx.showToast(err.message || 'Erro ao apagar mensagem.');
        }
      }
    };

    const noticeForm = state.container.querySelector('#comm-notice-form');
    if (noticeForm) {
      noticeForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        const inp = state.container.querySelector('#comm-notice-input');
        const txt = inp ? inp.value.trim() : '';
        if (!txt) return;
        await logActivity({
          userId: state.ctx && state.ctx.userId,
          authorName: (state.ctx && state.ctx.currentProfile && state.ctx.currentProfile.display_name) || 'MOD',
          actionType: 'aviso',
          summary: txt,
        });
        state.postingNotice = false;
        markCurrentTabSeen();
        render(false);
      });
    }

    const chatForm = state.container.querySelector('#comm-chat-form');
    const chatInput = state.container.querySelector('#comm-chat-input');
    if (chatForm && chatInput) {
      chatInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          chatForm.requestSubmit();
        }
      });

      chatForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        if (state.sending) return;
        const val = chatInput.value.trim();
        if (!val) return;
        state.sending = true;
        const sendBtn = state.container.querySelector('#comm-chat-send');
        if (sendBtn) sendBtn.disabled = true;
        try {
          await sendChatMessage(val);
          chatInput.value = '';
          render(true);
          const nextInp = state.container.querySelector('#comm-chat-input');
          if (nextInp) nextInp.focus();
        } catch (err) {
          if (state.ctx && state.ctx.showToast) state.ctx.showToast(err.message || 'Erro ao enviar mensagem.');
        } finally {
          state.sending = false;
        }
      });
    }
  }

  async function openModal(container, ctx, preferredTab) {
    state.container = container;
    state.ctx = Object.assign({}, state.ctx || {}, ctx || {});
    state.isOpen = true;

    if (preferredTab === 'feed' || preferredTab === 'chat') {
      state.activeTab = preferredTab;
    } else if (state.unreadChat > 0 && state.unreadFeed === 0) {
      state.activeTab = 'chat';
    } else if (state.unreadFeed > 0 && state.unreadChat === 0) {
      state.activeTab = 'feed';
    }

    container.innerHTML = '<div class="empty-state"><p>A carregar novidades e chat da turma...</p></div>';
    try {
      await fetchAll();
    } catch (e) {}
    markCurrentTabSeen();
    render(state.activeTab === 'chat');
  }

  function closeModal() {
    state.isOpen = false;
  }

  window.PortalCommunity = {
    initSession,
    updateContext,
    disconnect,
    openModal,
    closeModal,
    logActivity,
    fetchAll,
  };
})();
