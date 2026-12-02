(function () {
  'use strict';

  const SUPABASE_URL = 'https://eiglbnlnqchacdmhybwr.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_kTKm-j6jmxwfmhj7kTpctA_3okT65KT';
  const INTERNAL_DOMAIN = 'ltdia.iscte.app';

  if (!window.supabase || typeof window.supabase.createClient !== 'function') {
    console.error('SDK do Supabase não carregado.');
    window.PortalDB = null;
    return;
  }

  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });

  function normalizeUsername(raw) {
    const clean = String(raw || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9._-]+/g, '.')
      .replace(/^[._-]+|[._-]+$/g, '')
      .slice(0, 30);
    return clean;
  }

  function usernameToEmail(username) {
    return `${normalizeUsername(username)}@${INTERNAL_DOMAIN}`;
  }

  async function getPublicProfiles() {
    const { data, error } = await client.rpc('get_public_profiles');
    if (error) throw error;
    return Array.isArray(data) ? data : [];
  }

  async function getAllProfilesForAdmin() {
    const { data, error } = await client
      .from('profiles')
      .select('id, username, display_name, role')
      .order('display_name', { ascending: true });
    if (error) throw error;
    return Array.isArray(data) ? data : [];
  }

  async function getSession() {
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    return data.session || null;
  }

  async function getMyProfile(userId) {
    const { data, error } = await client
      .from('profiles')
      .select('id, username, display_name, avatar_bg, avatar_emoji, avatar_img, role, created_at')
      .eq('id', userId)
      .single();
    if (error) throw error;
    return data;
  }

  async function signInProfile(username, password) {
    const email = usernameToEmail(username);
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data;
  }

  async function signUpProfile({ displayName, password, avatarBg, avatarEmoji, avatarImg }) {
    const cleanName = String(displayName || '').trim();
    const username = normalizeUsername(cleanName);

    if (cleanName.length < 2 || cleanName.length > 40) {
      throw new Error('O nome deve ter entre 2 e 40 caracteres.');
    }
    if (!/^[a-z0-9._-]{2,30}$/.test(username)) {
      throw new Error('Usa letras ou números no nome (mínimo 2 caracteres).');
    }
    if (!password || password.length < 6) {
      throw new Error('A palavra-passe deve ter pelo menos 6 caracteres.');
    }

    const email = usernameToEmail(username);
    const { data, error } = await client.auth.signUp({
      email,
      password,
      options: {
        data: {
          username,
          display_name: cleanName,
          avatar_bg: avatarBg || '#2563eb',
          avatar_emoji: avatarEmoji || '🎓',
        },
      },
    });

    if (error) {
      if (/already registered|already exists/i.test(error.message || '')) {
        throw new Error(`Já existe um perfil com o nome "@${username}". Escolhe outro nome ou entra no perfil existente.`);
      }
      throw error;
    }

    if (!data.session || !data.user) {
      throw new Error('Conta criada, mas sem sessão ativa. Confirma no Supabase que "Confirm email" está desativado e o provider "Email" está ativo.');
    }

    if (avatarImg) {
      const { error: imgErr } = await client
        .from('profiles')
        .update({ avatar_img: avatarImg })
        .eq('id', data.user.id);
      if (imgErr) {
        console.warn('Perfil criado, mas falhou o envio da foto:', imgErr.message);
      }
    }

    return data;
  }

  async function updateMyProfile(userId, patch) {
    const payload = {};
    if (typeof patch.display_name === 'string') payload.display_name = patch.display_name.trim();
    if (typeof patch.avatar_bg === 'string') payload.avatar_bg = patch.avatar_bg;
    if (typeof patch.avatar_emoji === 'string') payload.avatar_emoji = patch.avatar_emoji;
    if (patch.avatar_img !== undefined) payload.avatar_img = patch.avatar_img;

    const { data, error } = await client
      .from('profiles')
      .update(payload)
      .eq('id', userId)
      .select('id, username, display_name, avatar_bg, avatar_emoji, avatar_img, role, created_at')
      .single();
    if (error) throw error;
    return data;
  }

  async function signOut() {
    const { error } = await client.auth.signOut();
    if (error) throw error;
  }

  async function fetchAllAttemptsPaged() {
    const pageSize = 1000;
    const all = [];
    for (let page = 0; page < 20; page++) {
      const from = page * pageSize;
      const to = from + pageSize - 1;
      const { data, error } = await client
        .from('attempts')
        .select('id, user_id, simulator_id, course_id, teste, storage_key, certas, total, pct, tempo_seg, raw_attempt, completed_at')
        .order('completed_at', { ascending: false })
        .range(from, to);
      if (error) throw error;
      if (!Array.isArray(data) || data.length === 0) break;
      all.push.apply(all, data);
      if (data.length < pageSize) break;
    }
    return all;
  }

  async function fetchAdminOverview() {
    const [profilesRes, attempts] = await Promise.all([
      client
        .from('profiles')
        .select('id, username, display_name, avatar_bg, avatar_emoji, avatar_img, role, created_at')
        .order('created_at', { ascending: true }),
      fetchAllAttemptsPaged(),
    ]);

    if (profilesRes.error) throw profilesRes.error;

    return {
      profiles: profilesRes.data || [],
      attempts: attempts || [],
    };
  }

  async function invokePublisher(body) {
    const session = await getSession();
    if (!session || !session.access_token) {
      throw new Error('Sessão expirada. Volta a iniciar sessão.');
    }

    const res = await fetch(`${SUPABASE_URL}/functions/v1/publish-simulator`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify(body),
    });

    const text = await res.text();
    let parsed = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch (e) {
      parsed = null;
    }

    if (!res.ok) {
      const msg = (parsed && parsed.error) || `Erro HTTP ${res.status} ao contactar Edge Function.`;
      throw new Error(msg);
    }
    return parsed || { ok: true };
  }

  async function publishSimulator(payload) {
    return invokePublisher(Object.assign({ action: 'publish' }, payload));
  }

  async function deleteSimulator(courseId, simulatorId) {
    return invokePublisher({ action: 'delete', courseId, simulatorId });
  }

  async function updateSimulator(courseId, simulatorId, meta) {
    return invokePublisher({ action: 'update_simulator', courseId, simulatorId, meta });
  }

  async function createCourse(payload) {
    return invokePublisher(Object.assign({ action: 'create_course' }, payload));
  }

  async function updateCourse(payload) {
    return invokePublisher(Object.assign({ action: 'update_course' }, payload));
  }

  async function deleteCourse(courseId, force) {
    return invokePublisher({ action: 'delete_course', courseId, force: Boolean(force) });
  }

  async function deleteProfile(targetUserId) {
    return invokePublisher({ action: 'delete_profile', targetUserId: targetUserId || null });
  }

  window.PortalDB = {
    client,
    normalizeUsername,
    usernameToEmail,
    getPublicProfiles,
    getAllProfilesForAdmin,
    getSession,
    getMyProfile,
    signInProfile,
    signUpProfile,
    updateMyProfile,
    signOut,
    fetchAdminOverview,
    publishSimulator,
    deleteSimulator,
    updateSimulator,
    createCourse,
    updateCourse,
    deleteCourse,
    deleteProfile,
  };
})();
