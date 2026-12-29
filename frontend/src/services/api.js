import { auth } from '../config/firebase';

// La URL de producción incluye /api (ver .github/workflows/deploy.yml)
export const API_URL = (process.env.REACT_APP_API_URL || 'http://localhost:3001/api')
  .replace(/\/+$/, '');

// Origen del backend sin el sufijo /api. Se usa para resolver las rutas
// relativas que devuelve el backend (por ejemplo /uploads/avatars/...).
export const API_ORIGIN = API_URL.replace(/\/api$/, '');

const JSON_HEADERS = { 'Content-Type': 'application/json' };
const REQUEST_TIMEOUT_MS = 30000;

// Idioma activo para el header Accept-Language: así el backend puede localizar
// errores y notificaciones. El perfil del usuario manda; si no, lo guardado.
export const getRequestLanguage = () => {
  try {
    const stored = localStorage.getItem('language');
    if (stored) return stored;
  } catch {
    // localStorage no disponible
  }
  if (typeof navigator !== 'undefined' && navigator.language) return navigator.language;
  return 'es';
};

// Claves de respuesta que contienen rutas de medios subidos al backend.
// El backend guarda rutas relativas (canónicas) y acá las hacemos absolutas
// para que funcionen aunque el frontend viva en otro origen (GitHub Pages).
const MEDIA_URL_KEYS = new Set([
  'avatar_url',
  'avatarUrl',
  'banner_url',
  'cover_url',
  'owner_avatar',
  'host_avatar',
  'guest_avatar',
  'actor_avatar',
  'club_avatar',
  'club_cover',
  'image_url'
]);

export const resolveMediaUrl = (value) => {
  if (typeof value !== 'string' || value === '') return value;
  if (/^(https?:|data:|blob:)/i.test(value)) return value;
  if (value.startsWith('/')) return `${API_ORIGIN}${value}`;
  return value;
};

export const rewriteMediaUrls = (value) => {
  if (Array.isArray(value)) return value.map(rewriteMediaUrls);
  if (!value || typeof value !== 'object') return value;

  const result = {};
  for (const [key, item] of Object.entries(value)) {
    result[key] = MEDIA_URL_KEYS.has(key) ? resolveMediaUrl(item) : rewriteMediaUrls(item);
  }
  return result;
};

export const getToken = async (forceRefresh = false) => {
  if (auth.currentUser) {
    const token = await auth.currentUser.getIdToken(forceRefresh);
    localStorage.setItem('token', token);
    return token;
  }

  return localStorage.getItem('token');
};

const notifyExpired = () => {
  window.dispatchEvent(new Event('auth:expired'));
};

export const apiFetch = async (path, options = {}, retried = false) => {
  let token = null;

  try {
    token = await getToken(false);
  } catch (error) {
    token = localStorage.getItem('token');
  }

  const headers = { ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  headers['Accept-Language'] = getRequestLanguage();

  const controller = new AbortController();
  const externalSignal = options.signal;
  const timeoutMs = Number.isFinite(options.timeoutMs) ? options.timeoutMs : REQUEST_TIMEOUT_MS;
  const fetchOptions = { ...options };
  delete fetchOptions.timeoutMs;
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort);
    }
  }
  let response;

  try {
    response = await fetch(`${API_URL}${path}`, {
      ...fetchOptions,
      headers,
      signal: controller.signal
    });
  } catch (error) {
    if (error.name === 'AbortError') {
      if (!timedOut) {
        // Cancelado por el caller (no por el timeout): propagar tal cual.
        throw error;
      }
      const timeoutError = new Error('El servidor tardó demasiado en responder. Intentá de nuevo.');
      timeoutError.code = 'TIMEOUT';
      throw timeoutError;
    }
    const networkError = new Error('No se pudo conectar con el servidor. Intentá nuevamente en unos minutos.');
    networkError.code = 'NETWORK_ERROR';
    throw networkError;
  } finally {
    clearTimeout(timeoutId);
    if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
  }

  if (response.status === 401) {
    if (!retried) {
      const freshToken = await getToken(true).catch(() => null);
      if (freshToken) {
        return apiFetch(path, options, true);
      }
    }
    notifyExpired();
  }

  return response;
};

const parseResponse = async (response) => {
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(data.error || `Error ${response.status}`);
    error.status = response.status;
    error.code = data.code;
    throw error;
  }

  return rewriteMediaUrls(data);
};

const jsonRequest = async (path, options = {}) => {
  const response = await apiFetch(path, options);
  return parseResponse(response);
};

// ============================================
// API DE AUTENTICACIÓN
// ============================================
export const authAPI = {
  me: () => jsonRequest('/auth/me'),

  changeUsername: (newUsername) => jsonRequest('/auth/username', {
    method: 'PUT',
    headers: JSON_HEADERS,
    body: JSON.stringify({ newUsername })
  }),

  deleteAccount: (password) => jsonRequest('/auth/account', {
    method: 'DELETE',
    headers: JSON_HEADERS,
    body: JSON.stringify({ password })
  })
};

// ============================================
// API DE ANIMES
// ============================================
export const animeAPI = {
  getAll: () => jsonRequest('/animes'),

  search: (q) => jsonRequest(`/animes/search?q=${encodeURIComponent(q)}`),

  news: () => jsonRequest('/animes/news'),

  create: (animeData) => jsonRequest('/animes', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(animeData)
  }),

  importMany: (animes, options = {}) => jsonRequest('/animes/import', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({ animes, ...options }),
    timeoutMs: 60000
  }),

  refreshCovers: (limit = 10) => jsonRequest('/animes/refresh-covers', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({ limit }),
    timeoutMs: 90000
  }),

  update: (id, animeData) => jsonRequest(`/animes/${id}`, {
    method: 'PUT',
    headers: JSON_HEADERS,
    body: JSON.stringify(animeData)
  }),

  delete: (id) => jsonRequest(`/animes/${id}`, {
    method: 'DELETE'
  })
};

// ============================================
// API DE CALIFICACIONES POR TEMPORADA/EPISODIO
// ============================================
export const ratingAPI = {
  getAll: (animeId) => jsonRequest(`/animes/${animeId}/ratings`),

  set: (animeId, { temporada, episodio, calificacion }) => jsonRequest(`/animes/${animeId}/ratings`, {
    method: 'PUT',
    headers: JSON_HEADERS,
    body: JSON.stringify({ temporada, episodio, calificacion })
  }),

  remove: (animeId, temporada, episodio = 0) => {
    const params = new URLSearchParams({ temporada: String(temporada) });
    if (episodio) params.set('episodio', String(episodio));
    return jsonRequest(`/animes/${animeId}/ratings?${params.toString()}`, {
      method: 'DELETE'
    });
  }
};

// ============================================
// API DE STREAMING
// ============================================
export const streamingAPI = {
  getServices: () => jsonRequest('/streaming/services'),

  get: (animeId) => jsonRequest(`/streaming/animes/${animeId}`),

  set: (animeId, { service_id, url }) => jsonRequest(`/streaming/animes/${animeId}`, {
    method: 'PUT',
    headers: JSON_HEADERS,
    body: JSON.stringify({ service_id, url })
  }),

  remove: (animeId) => jsonRequest(`/streaming/animes/${animeId}`, {
    method: 'DELETE'
  })
};

// ============================================
// API DE PERFIL / XP / LOGROS
// ============================================
export const profileAPI = {
  getMe: () => jsonRequest('/profile/me'),

  updateMe: (data) => jsonRequest('/profile/me', {
    method: 'PUT',
    headers: JSON_HEADERS,
    body: JSON.stringify(data)
  }),

  updateLanguage: (language) => jsonRequest('/profile/language', {
    method: 'PATCH',
    headers: JSON_HEADERS,
    body: JSON.stringify({ language })
  }),

  uploadAvatar: (image) => jsonRequest('/profile/avatar', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({ image })
  }),

  removeAvatar: () => jsonRequest('/profile/avatar', {
    method: 'DELETE'
  }),

  uploadBanner: (image) => jsonRequest('/profile/banner', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({ image })
  }),

  removeBanner: () => jsonRequest('/profile/banner', {
    method: 'DELETE'
  }),

  getPublic: (username) => jsonRequest(`/profile/${encodeURIComponent(username)}`)
};

// ============================================
// API DE PUBLICIDAD
// ============================================
export const adsAPI = {
  getForSlot: (slot) => jsonRequest(`/ads/${encodeURIComponent(slot)}`),

  setConsent: (consent) => jsonRequest('/ads/consent', {
    method: 'PUT',
    headers: JSON_HEADERS,
    body: JSON.stringify({ consent })
  })
};

// ============================================
// API DE BILLING / ENTITLEMENTS
// ============================================
export const billingAPI = {
  me: () => jsonRequest('/billing/me'),

  plans: () => jsonRequest('/billing/plans'),

  checkout: (plan, provider) => jsonRequest('/billing/checkout', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({ plan, provider })
  }),

  portal: (provider) => jsonRequest('/billing/portal', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({ provider })
  }),

  sync: (provider) => jsonRequest('/billing/sync', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({ provider })
  })
};

// ============================================
// API DE SCHEDULES
// ============================================
export const scheduleAPI = {
  getAll: () => jsonRequest('/schedules'),

  create: (scheduleData) => jsonRequest('/schedules', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(scheduleData)
  }),

  update: (id, data) => jsonRequest(`/schedules/${id}`, {
    method: 'PUT',
    headers: JSON_HEADERS,
    body: JSON.stringify(data)
  }),

  delete: (id) => jsonRequest(`/schedules/${id}`, {
    method: 'DELETE'
  })
};
// ============================================
// API SOCIAL: AMIGOS
// ============================================
export const socialAPI = {
  searchUsers: (q) => jsonRequest(`/social/users?q=${encodeURIComponent(q)}`),

  getFriends: () => jsonRequest('/social/friends'),

  sendFriendRequest: (username) => jsonRequest('/social/friends/request', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({ username })
  }),

  respondFriendRequest: (requestId, accept) => jsonRequest('/social/friends/respond', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({ request_id: requestId, accept })
  }),

  removeFriend: (friendId) => jsonRequest(`/social/friends/${friendId}`, {
    method: 'DELETE'
  }),

  getDirectThreads: () => jsonRequest('/social/messages/threads'),

  getDirectMessages: (friendId, { before, limit } = {}) => {
    const params = new URLSearchParams();
    if (before) params.set('before', String(before));
    if (limit) params.set('limit', String(limit));
    const query = params.toString();
    return jsonRequest(`/social/messages/${friendId}${query ? `?${query}` : ''}`);
  },

  sendDirectMessage: (friendId, content) => jsonRequest(`/social/messages/${friendId}`, {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({ content })
  }),

  getWatchParties: () => jsonRequest('/social/watch-parties'),

  createWatchParty: (friendId, animeId) => jsonRequest('/social/watch-parties', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({ friend_id: friendId, anime_id: animeId })
  }),

  getWatchParty: (id) => jsonRequest(`/social/watch-parties/${id}`),

  updateWatchParty: (id, data) => jsonRequest(`/social/watch-parties/${id}`, {
    method: 'PUT',
    headers: JSON_HEADERS,
    body: JSON.stringify(data)
  }),

  leaveWatchParty: (id) => jsonRequest(`/social/watch-parties/${id}`, { method: 'DELETE' }),

  getWatchPartyMessages: (id) => jsonRequest(`/social/watch-parties/${id}/messages`),

  sendWatchPartyMessage: (id, content) => jsonRequest(`/social/watch-parties/${id}/messages`, {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({ content })
  })
};

// ============================================
// API DE CLUBES
// ============================================
export const clubAPI = {
  getAll: (q = '', { limit, offset, visibility } = {}) => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (limit) params.set('limit', String(limit));
    if (offset) params.set('offset', String(offset));
    if (visibility) params.set('visibility', visibility);
    const query = params.toString();
    return jsonRequest(`/clubs${query ? `?${query}` : ''}`);
  },

  create: ({ name, description, is_private, avatar_url, cover_url }) => jsonRequest('/clubs', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({
      name,
      description,
      is_private: Boolean(is_private),
      avatar_url,
      cover_url
    })
  }),

  update: (id, data) => jsonRequest(`/clubs/${id}`, {
    method: 'PUT',
    headers: JSON_HEADERS,
    body: JSON.stringify(data)
  }),

  get: (id) => jsonRequest(`/clubs/${id}`),

  join: (id) => jsonRequest(`/clubs/${id}/join`, { method: 'POST' }),

  leave: (id) => jsonRequest(`/clubs/${id}/leave`, { method: 'DELETE' }),

  remove: (id) => jsonRequest(`/clubs/${id}`, { method: 'DELETE' }),

  invite: (id, username) => jsonRequest(`/clubs/${id}/invite`, {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({ username })
  }),

  getInvitations: (id) => jsonRequest(`/clubs/${id}/invitations`),

  getMyInvitations: () => jsonRequest('/clubs/invitations'),

  respondInvitation: (invitationId, accept) => jsonRequest(`/clubs/invitations/${invitationId}/respond`, {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({ accept })
  }),

  getPosts: (id, { limit, before } = {}) => {
    const params = new URLSearchParams();
    if (limit) params.set('limit', String(limit));
    if (before) params.set('before', String(before));
    const query = params.toString();
    return jsonRequest(`/clubs/${id}/posts${query ? `?${query}` : ''}`);
  },

  createPost: (id, content, image) => jsonRequest(`/clubs/${id}/posts`, {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({ content, image })
  }),

  deletePost: (id, postId) => jsonRequest(`/clubs/${id}/posts/${postId}`, { method: 'DELETE' }),

  setPostReaction: (id, postId, reaction) => jsonRequest(`/clubs/${id}/posts/${postId}/reaction`, {
    method: 'PUT',
    headers: JSON_HEADERS,
    body: JSON.stringify({ reaction })
  }),

  removePostReaction: (id, postId) => jsonRequest(`/clubs/${id}/posts/${postId}/reaction`, {
    method: 'DELETE'
  }),

  getMessages: (id, { limit, before } = {}) => {
    const params = new URLSearchParams();
    if (limit) params.set('limit', String(limit));
    if (before) params.set('before', String(before));
    const query = params.toString();
    return jsonRequest(`/clubs/${id}/messages${query ? `?${query}` : ''}`);
  },

  createMessage: (id, content) => jsonRequest(`/clubs/${id}/messages`, {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({ content })
  }),

  deleteMessage: (id, messageId) => jsonRequest(`/clubs/${id}/messages/${messageId}`, { method: 'DELETE' })
};

// ============================================
// API DE LISTAS PERSONALIZADAS
// ============================================
export const listAPI = {
  getAll: () => jsonRequest('/lists'),

  create: (nombre) => jsonRequest('/lists', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({ nombre })
  }),

  get: (id) => jsonRequest(`/lists/${id}`),

  update: (id, nombre) => jsonRequest(`/lists/${id}`, {
    method: 'PUT',
    headers: JSON_HEADERS,
    body: JSON.stringify({ nombre })
  }),

  remove: (id) => jsonRequest(`/lists/${id}`, { method: 'DELETE' }),

  addItem: (id, animeId) => jsonRequest(`/lists/${id}/items`, {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({ anime_id: animeId })
  }),

  removeItem: (id, animeId) => jsonRequest(`/lists/${id}/items/${animeId}`, { method: 'DELETE' })
};

// ============================================
// API DE NOTIFICACIONES
// ============================================
export const notificationAPI = {
  getAll: ({ limit, before } = {}) => {
    const params = new URLSearchParams();
    if (limit) params.set('limit', String(limit));
    if (before) params.set('before', String(before));
    const query = params.toString();
    return jsonRequest(`/notifications${query ? `?${query}` : ''}`);
  },

  getSettings: () => jsonRequest('/notifications/settings'),

  updateSettings: (settings) => jsonRequest('/notifications/settings', {
    method: 'PUT',
    headers: JSON_HEADERS,
    body: JSON.stringify(settings)
  }),

  markRead: (id) => jsonRequest(`/notifications/${id}/read`, {
    method: 'POST'
  }),

  markAllRead: () => jsonRequest('/notifications/read-all', {
    method: 'POST'
  })
};
