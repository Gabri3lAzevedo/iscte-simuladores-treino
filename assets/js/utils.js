(function () {
  'use strict';

  function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeGet(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }

  function safeSet(key, val) {
    try { localStorage.setItem(key, val); } catch (e) {}
  }

  function safeRemove(key) {
    try { localStorage.removeItem(key); } catch (e) {}
  }

  function normName(raw) {
    return String(raw || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()
      .replace(/\s+/g, ' ');
  }

  function safeHexColor(val, fallback) {
    const clean = String(val || '').trim();
    return /^#[0-9a-f]{6}$/i.test(clean) ? clean : (fallback || '#2563eb');
  }

  function safeAvatarImg(val) {
    const s = String(val || '').trim();
    return /^data:image\/(jpeg|jpg|png|webp|gif);base64,[a-z0-9+/=]+$/i.test(s) ? s : null;
  }

  function renderAvatarInto(container, profileLike) {
    if (!container) return;
    const bg = safeHexColor(profileLike && profileLike.avatar_bg);
    const imgSrc = safeAvatarImg(profileLike && profileLike.avatar_img);
    const hasImg = Boolean(imgSrc);
    container.innerHTML = '';
    container.style.backgroundColor = bg;
    container.style.setProperty('--avatar-ring', bg);
    container.style.borderColor = hasImg ? bg : '';
    container.classList.toggle('has-photo', hasImg);
    if (hasImg) {
      const img = document.createElement('img');
      img.src = imgSrc;
      img.alt = (profileLike && profileLike.display_name) || 'Avatar';
      container.appendChild(img);
    } else {
      container.textContent = (profileLike && profileLike.avatar_emoji) || '🎓';
    }
  }

  function buildAvatarHtml(profileLike, sizeClass) {
    const bg = safeHexColor(profileLike && profileLike.avatar_bg);
    const imgSrc = safeAvatarImg(profileLike && profileLike.avatar_img);
    const baseCls = sizeClass ? `profile-avatar-box ${sizeClass}` : 'profile-avatar-box';
    const cls = imgSrc ? `${baseCls} has-photo` : baseCls;
    if (imgSrc) {
      return `<div class="${cls}" style="--avatar-ring:${bg};background-color:${bg};border-color:${bg};"><img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(profileLike.display_name || 'Avatar')}"></div>`;
    }
    return `<div class="${cls}" style="--avatar-ring:${bg};background-color:${bg};">${escapeHtml((profileLike && profileLike.avatar_emoji) || '🎓')}</div>`;
  }

  function isMobileViewport() {
    return window.innerWidth < 640 ||
      (window.innerWidth < 900 && Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches));
  }

  function formatDatePt(isoStr) {
    if (!isoStr) return '';
    try {
      return new Date(isoStr).toLocaleDateString('pt-PT', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
    } catch (e) {
      return '';
    }
  }

  function formatDateTimePt(isoStr) {
    if (!isoStr) return '—';
    try {
      return new Date(isoStr).toLocaleString('pt-PT', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch (e) {
      return '—';
    }
  }

  function countContributions(profile, { materials, simulators, ideas }) {
    const pKey = normName(profile && profile.display_name);
    const pid = profile && profile.id;
    const matList = Array.isArray(materials) ? materials : [];
    const simList = Array.isArray(simulators) ? simulators : [];
    const ideaList = Array.isArray(ideas) ? ideas : [];

    const ppts = matList.filter(function (m) {
      return m.section === 'powerpoint' && ((pid && m.uploaded_by === pid) || (pKey && normName(m.author_name) === pKey));
    });
    const resumos = matList.filter(function (m) {
      return m.section === 'resumos' && ((pid && m.uploaded_by === pid) || (pKey && normName(m.author_name) === pKey));
    });
    const testMats = matList.filter(function (m) {
      return (m.section === 'testes' || m.section === 'exame') && ((pid && m.uploaded_by === pid) || (pKey && normName(m.author_name) === pKey));
    });
    const sims = simList.filter(function (s) {
      return (pid && s.authorId === pid) || (pKey && normName(s.autor) === pKey);
    });
    const userIdeas = ideaList.filter(function (it) {
      return (pid && it.user_id === pid) || (pKey && normName(it.author_name) === pKey);
    });
    const ideaPts = userIdeas.reduce(function (acc, it) {
      return acc + (Number(it.points) || 3);
    }, 0);

    return {
      ppts,
      resumos,
      testMats,
      sims,
      ideas: userIdeas,
      pptsCount: ppts.length,
      resumosCount: resumos.length,
      simsCount: sims.length + testMats.length,
      ideasCount: userIdeas.length,
      ideaPts,
      totalPts: ppts.length + resumos.length + sims.length + testMats.length + ideaPts,
    };
  }

  async function copyTextToClipboard(text) {
    const str = String(text || '');
    if (!str) return false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(str);
        return true;
      }
    } catch (e) {}
    try {
      const ta = document.createElement('textarea');
      ta.value = str;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return Boolean(ok);
    } catch (e) {
      return false;
    }
  }

  window.PortalUtils = {
    escapeHtml,
    safeGet,
    safeSet,
    safeRemove,
    normName,
    safeHexColor,
    safeAvatarImg,
    renderAvatarInto,
    buildAvatarHtml,
    isMobileViewport,
    formatDatePt,
    formatDateTimePt,
    countContributions,
    copyTextToClipboard,
  };
})();
