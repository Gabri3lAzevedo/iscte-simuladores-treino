(function () {
  'use strict';

  const POINTS = {
    powerpoint: 1,
    resumos: 1,
    simulator: 1,
    idea: 3,
  };

  function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normName(raw) {
    return String(raw || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()
      .replace(/\s+/g, ' ');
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
    const baseCls = sizeClass ? `profile-avatar-box ${sizeClass}` : 'profile-avatar-box';
    const cls = imgSrc ? `${baseCls} has-photo` : baseCls;
    if (imgSrc) {
      return `<div class="${cls}" style="--avatar-ring:${bg};background-color:${bg};border-color:${bg};"><img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(profileLike.display_name || 'Avatar')}"></div>`;
    }
    return `<div class="${cls}" style="--avatar-ring:${bg};background-color:${bg};">${escapeHtml((profileLike && profileLike.avatar_emoji) || '🎓')}</div>`;
  }

  async function fetchFeatureIdeas() {
    if (!window.PortalDB) return [];
    const { data, error } = await window.PortalDB.client
      .from('feature_ideas')
      .select('id, user_id, author_name, titulo, descricao, points, awarded_by, created_at')
      .order('created_at', { ascending: false });

    if (error) {
      if (/relation .* does not exist|could not find the table/i.test(error.message || '')) {
        console.warn('Tabela public.feature_ideas ainda não criada. Executa supabase/sql/fase4b_podio_ideias.sql no Supabase.');
        return [];
      }
      throw error;
    }
    return Array.isArray(data) ? data : [];
  }

  async function awardFeatureIdea({ userId, authorName, titulo, descricao, points }) {
    const cleanTitle = String(titulo || '').trim();
    if (cleanTitle.length < 2) {
      throw new Error('Escreve um título para a ideia (mínimo 2 caracteres).');
    }
    const pts = Math.max(1, Math.min(20, parseInt(points, 10) || POINTS.idea));
    const { data, error } = await window.PortalDB.client
      .from('feature_ideas')
      .insert({
        user_id: userId || null,
        author_name: String(authorName || 'Estudante').trim(),
        titulo: cleanTitle,
        descricao: String(descricao || '').trim() || null,
        points: pts,
      })
      .select('id, user_id, author_name, titulo, descricao, points, awarded_by, created_at')
      .single();
    if (error) {
      if (/feature_ideas|schema cache|does not exist/i.test(error.message || '')) {
        throw new Error('Tabela "public.feature_ideas" não encontrada no Supabase. Abre o SQL Editor, executa "supabase/sql/fase4b_podio_ideias.sql" e tenta novamente.');
      }
      throw error;
    }
    return data;
  }

  async function deleteFeatureIdea(id) {
    const { error } = await window.PortalDB.client
      .from('feature_ideas')
      .delete()
      .eq('id', id);
    if (error) throw error;
  }

  function computeLeaderboard({ materials, simulators, ideas, publicProfiles }) {
    const entries = new Map();
    const profileByKey = new Map();

    // Indexar perfis públicos (por display_name normalizado e por username)
    const profilesList = Array.isArray(publicProfiles) ? publicProfiles : [];
    for (let i = 0; i < profilesList.length; i++) {
      const p = profilesList[i];
      const dispKey = normName(p.display_name);
      const userKey = normName(p.username);
      if (dispKey) profileByKey.set(dispKey, p);
      if (userKey && !profileByKey.has(userKey)) profileByKey.set(userKey, p);

      const canonicalKey = dispKey || userKey;
      if (canonicalKey && !entries.has(canonicalKey)) {
        entries.set(canonicalKey, {
          key: canonicalKey,
          display_name: p.display_name || p.username,
          username: p.username || '',
          avatar_bg: p.avatar_bg || '#2563eb',
          avatar_emoji: p.avatar_emoji || '🎓',
          avatar_img: p.avatar_img || null,
          powerpoints: 0,
          resumos: 0,
          simulators: 0,
          ideasCount: 0,
          ideaPoints: 0,
          totalPoints: 0,
        });
      }
    }

    const restrictToActiveProfiles = profilesList.length > 0;

    function ensurePerson(rawName) {
      const clean = String(rawName || '').trim();
      if (!clean) return null;
      const k = normName(clean);
      const matchedProfile = profileByKey.get(k);

      // Ignorar contribuições de perfis já eliminados quando temos a lista de perfis ativos
      if (restrictToActiveProfiles && !matchedProfile) {
        return null;
      }

      const canonicalKey = matchedProfile
        ? (normName(matchedProfile.display_name) || normName(matchedProfile.username))
        : k;

      if (!entries.has(canonicalKey)) {
        entries.set(canonicalKey, {
          key: canonicalKey,
          display_name: matchedProfile ? (matchedProfile.display_name || matchedProfile.username) : clean,
          username: matchedProfile ? matchedProfile.username : '',
          avatar_bg: (matchedProfile && matchedProfile.avatar_bg) || '#475569',
          avatar_emoji: (matchedProfile && matchedProfile.avatar_emoji) || '🎓',
          avatar_img: (matchedProfile && matchedProfile.avatar_img) || null,
          powerpoints: 0,
          resumos: 0,
          simulators: 0,
          ideasCount: 0,
          ideaPoints: 0,
          totalPoints: 0,
        });
      }
      return entries.get(canonicalKey);
    }

    // 1. Materiais (PowerPoints e Resumos = 1 pt cada)
    const matList = Array.isArray(materials) ? materials : [];
    for (let i = 0; i < matList.length; i++) {
      const m = matList[i];
      const person = ensurePerson(m.author_name || 'Gabriel');
      if (!person) continue;
      if (m.section === 'powerpoint') person.powerpoints += 1;
      else if (m.section === 'resumos') person.resumos += 1;
    }

    // 2. Simuladores (Testes de Treino + Exames = 1 pt cada)
    const simList = Array.isArray(simulators) ? simulators : [];
    for (let i = 0; i < simList.length; i++) {
      const s = simList[i];
      const person = ensurePerson(s.autor || 'Gabriel');
      if (!person) continue;
      person.simulators += 1;
    }

    // 3. Ideias de funcionalidades aprovadas (3 pts por defeito)
    const ideaList = Array.isArray(ideas) ? ideas : [];
    for (let i = 0; i < ideaList.length; i++) {
      const it = ideaList[i];
      const person = ensurePerson(it.author_name);
      if (!person) continue;
      const pts = Number.isFinite(Number(it.points)) ? Number(it.points) : POINTS.idea;
      person.ideasCount += 1;
      person.ideaPoints += pts;
    }

    const all = Array.from(entries.values()).map(function (e) {
      e.totalPoints =
        e.powerpoints * POINTS.powerpoint +
        e.resumos * POINTS.resumos +
        e.simulators * POINTS.simulator +
        e.ideaPoints;
      return e;
    });

    const overall = all.slice().sort(function (a, b) {
      if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
      if (b.simulators !== a.simulators) return b.simulators - a.simulators;
      if (b.resumos !== a.resumos) return b.resumos - a.resumos;
      if (b.powerpoints !== a.powerpoints) return b.powerpoints - a.powerpoints;
      return a.display_name.localeCompare(b.display_name, 'pt');
    });

    function rankBy(field) {
      return all
        .filter(function (e) { return e[field] > 0; })
        .sort(function (a, b) {
          if (b[field] !== a[field]) return b[field] - a[field];
          if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
          return a.display_name.localeCompare(b.display_name, 'pt');
        });
    }

    return {
      overall,
      top3: overall.filter(function (e) { return e.totalPoints > 0; }).slice(0, 3),
      byCategory: {
        powerpoints: rankBy('powerpoints'),
        resumos: rankBy('resumos'),
        simulators: rankBy('simulators'),
        ideas: rankBy('ideaPoints'),
      },
    };
  }

  function buildPodiumSlot(entry, rank) {
    const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : '🥉';
    const cls = rank === 1 ? 'podium-slot is-first' : rank === 2 ? 'podium-slot is-second' : 'podium-slot is-third';
    if (!entry) {
      return `
        <div class="${cls} is-vacant">
          <div class="podium-avatar-wrap">
            <span class="podium-medal" aria-hidden="true">${medal}</span>
            <div class="profile-avatar-box profile-avatar-podium podium-vacant-avatar">?</div>
          </div>
          <strong class="podium-name">Lugar livre</strong>
          <span class="podium-pts">0 pts</span>
          <div class="podium-pedestal"><span>${rank}.º</span></div>
        </div>
      `;
    }
    return `
      <div class="${cls}">
        <div class="podium-avatar-wrap">
          <span class="podium-medal" aria-hidden="true">${medal}</span>
          ${buildAvatarHtml(entry, 'profile-avatar-podium')}
        </div>
        <strong class="podium-name">${escapeHtml(entry.display_name)}</strong>
        <span class="podium-pts">${entry.totalPoints} ${entry.totalPoints === 1 ? 'pt' : 'pts'}</span>
        <div class="podium-pedestal"><span>${rank}.º</span></div>
      </div>
    `;
  }

  function buildMiniCategoryCard(title, icon, list, valueFormatter, currentNameKey) {
    const top = list.slice(0, 5);
    return `
      <article class="podium-mini-card">
        <div class="podium-mini-head">
          <span aria-hidden="true">${icon}</span>
          <h4>${escapeHtml(title)}</h4>
        </div>
        ${top.length === 0 ? `
          <p class="podium-mini-empty">Ainda sem contribuições</p>
        ` : `
          <ol class="podium-mini-list">
            ${top.map(function (item, idx) {
              const isMe = currentNameKey && item.key === currentNameKey;
              return `
                <li class="${isMe ? 'is-me' : ''}">
                  <span class="podium-mini-rank">${idx + 1}.º</span>
                  ${buildAvatarHtml(item, 'profile-avatar-xs')}
                  <span class="podium-mini-name">${escapeHtml(item.display_name)}</span>
                  <strong class="podium-mini-val">${escapeHtml(valueFormatter(item))}</strong>
                </li>
              `;
            }).join('')}
          </ol>
        `}
      </article>
    `;
  }

  function renderPodiumModal(container, ctx) {
    // ctx: { materials, simulators, ideas, publicProfiles, currentProfile }
    const board = computeLeaderboard(ctx);
    const currentKey = ctx.currentProfile ? normName(ctx.currentProfile.display_name) : '';
    const first = board.top3[0] || null;
    const second = board.top3[1] || null;
    const third = board.top3[2] || null;
    const activeKeys = new Set(board.overall.map(function (e) { return e.key; }));
    const rawIdeasList = Array.isArray(ctx.ideas) ? ctx.ideas : [];
    const ideasList = activeKeys.size > 0
      ? rawIdeasList.filter(function (it) {
          const k = normName(it.author_name);
          return activeKeys.has(k) || board.overall.some(function (e) { return normName(e.username) === k; });
        })
      : rawIdeasList;

    container.innerHTML = `
      <div class="podium-stack">
        <div class="podium-rules-bar">
          <span class="podium-rule-chip">PPT: <strong>1 pt</strong></span>
          <span class="podium-rule-chip">Resumo: <strong>1 pt</strong></span>
          <span class="podium-rule-chip">Testes + Exames: <strong>1 pt</strong></span>
          <span class="podium-rule-chip is-highlight podium-tip-trigger" tabindex="0" aria-describedby="podium-idea-tip">Ideia aprovada: <strong>3 pts</strong><span class="podium-tip-icon" aria-hidden="true">ⓘ</span><span id="podium-idea-tip" class="podium-tooltip" role="tooltip">Tens uma ideia de funcionalidade ou melhoria para o site? Diz ao Gabriel — se ele gostar e adicionar ao LTDIA Hub, ganhas <strong>+3 pontos extra</strong> no Pódio!</span></span>
        </div>

        <section class="podium-stage" aria-label="Top 3 Contribuidores">
          ${buildPodiumSlot(second, 2)}
          ${buildPodiumSlot(first, 1)}
          ${buildPodiumSlot(third, 3)}
        </section>

        <section class="podium-section">
          <h4 class="prefs-title">Ranking Geral da Turma</h4>
          <div class="admin-table-wrap">
            <table class="admin-table podium-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Colega</th>
                  <th>PPT</th>
                  <th>Resumos</th>
                  <th>Testes + Exames</th>
                  <th>Ideias</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                ${board.overall.length === 0 ? `
                  <tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:1.25rem;">Ainda sem contribuições registadas.</td></tr>
                ` : board.overall.map(function (row, idx) {
                  const isMe = currentKey && row.key === currentKey;
                  const rankBadge = idx === 0 && row.totalPoints > 0 ? '🥇' : idx === 1 && row.totalPoints > 0 ? '🥈' : idx === 2 && row.totalPoints > 0 ? '🥉' : `${idx + 1}.º`;
                  return `
                    <tr class="${isMe ? 'podium-row-me' : ''}">
                      <td class="podium-rank-cell">${rankBadge}</td>
                      <td>
                        <div class="admin-user-cell">
                          ${buildAvatarHtml(row, 'profile-avatar-sm')}
                          <div>
                            <strong>${escapeHtml(row.display_name)}</strong>
                            ${isMe ? '<span class="badge badge-tipo-oficial" style="margin-left:0.35rem;">Tu</span>' : ''}
                          </div>
                        </div>
                      </td>
                      <td>${row.powerpoints}</td>
                      <td>${row.resumos}</td>
                      <td>${row.simulators}</td>
                      <td>${row.ideasCount > 0 ? `${row.ideasCount} <span class="field-hint">(+${row.ideaPoints})</span>` : '0'}</td>
                      <td><strong class="podium-total-pill">${row.totalPoints} ${row.totalPoints === 1 ? 'pt' : 'pts'}</strong></td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </section>

        <section class="podium-section">
          <h4 class="prefs-title">Rankings por Categoria</h4>
          <div class="podium-mini-grid">
            ${buildMiniCategoryCard('PowerPoints', '📊', board.byCategory.powerpoints, function (e) { return `${e.powerpoints}`; }, currentKey)}
            ${buildMiniCategoryCard('Resumos', '📝', board.byCategory.resumos, function (e) { return `${e.resumos}`; }, currentKey)}
            ${buildMiniCategoryCard('Testes + Exames', '🎯', board.byCategory.simulators, function (e) { return `${e.simulators}`; }, currentKey)}
            ${buildMiniCategoryCard('Ideias (+3 pts)', '💡', board.byCategory.ideas, function (e) { return `${e.ideasCount} (+${e.ideaPoints})`; }, currentKey)}
          </div>
        </section>

        ${ideasList.length > 0 ? `
          <section class="podium-section">
            <h4 class="prefs-title">Mural de Ideias Implementadas (${ideasList.length})</h4>
            <div class="podium-ideas-list">
              ${ideasList.slice(0, 12).map(function (it) {
                return `
                  <div class="podium-idea-item">
                    <div class="podium-idea-main">
                      <strong>💡 ${escapeHtml(it.titulo)}</strong>
                      ${it.descricao ? `<span class="podium-idea-desc">${escapeHtml(it.descricao)}</span>` : ''}
                    </div>
                    <div class="podium-idea-meta">
                      <span>por <strong>${escapeHtml(it.author_name)}</strong></span>
                      <span class="badge badge-tipo-exame">+${it.points} pts</span>
                      <span class="field-hint">${escapeHtml(formatDatePt(it.created_at))}</span>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </section>
        ` : ''}
      </div>
    `;
  }

  window.PortalPodium = {
    POINTS,
    fetchFeatureIdeas,
    awardFeatureIdea,
    deleteFeatureIdea,
    computeLeaderboard,
    renderPodiumModal,
  };
})();
