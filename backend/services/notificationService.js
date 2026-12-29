const db = require('../config/database');
const pushNotificationService = require('./pushNotificationService');
const { getAppBaseUrl } = require('../utils/notificationLinks');
const { t, normalizeLanguage } = require('../i18n');
const logger = require('../utils/logger');

const NOTIFICATION_SETTINGS_DEFAULTS = {
  calendar_enabled: true,
  friend_requests_enabled: true,
  club_posts_enabled: true,
  club_chat_enabled: true,
  club_invites_enabled: true,
  direct_messages_enabled: true,
  watch_parties_enabled: true
};

const NOTIFICATION_CATEGORY_BY_TYPE = {
  calendar: 'calendar',
  friend_request: 'friend_requests',
  friend_accepted: 'friend_requests',
  club_post: 'club_posts',
  club_chat: 'club_chat',
  club_invite: 'club_invites',
  direct_message: 'direct_messages',
  watch_party_invite: 'watch_parties',
  watch_party_message: 'watch_parties'
};

const SETTING_COLUMN_BY_CATEGORY = {
  calendar: 'calendar_enabled',
  friend_requests: 'friend_requests_enabled',
  club_posts: 'club_posts_enabled',
  club_chat: 'club_chat_enabled',
  club_invites: 'club_invites_enabled',
  direct_messages: 'direct_messages_enabled',
  watch_parties: 'watch_parties_enabled'
};

const CLUB_NOTIFICATION_TYPES = new Set(['club_post', 'club_chat', 'club_invite']);

function mapSettings(row) {
  if (!row) return { ...NOTIFICATION_SETTINGS_DEFAULTS };
  return {
    calendar_enabled: Boolean(Number(row.calendar_enabled)),
    friend_requests_enabled: Boolean(Number(row.friend_requests_enabled)),
    club_posts_enabled: Boolean(Number(row.club_posts_enabled)),
    club_chat_enabled: Boolean(Number(row.club_chat_enabled)),
    club_invites_enabled: Boolean(Number(row.club_invites_enabled)),
    direct_messages_enabled: Boolean(Number(row.direct_messages_enabled)),
    watch_parties_enabled: Boolean(Number(row.watch_parties_enabled))
  };
}

async function getNotificationSettings(userId) {
  const [rows] = await db.query(
    `SELECT calendar_enabled, friend_requests_enabled, club_posts_enabled, club_chat_enabled,
            club_invites_enabled, direct_messages_enabled, watch_parties_enabled
     FROM notification_settings WHERE user_id = ? LIMIT 1`,
    [userId]
  );
  return mapSettings(rows[0]);
}

async function updateNotificationSettings(userId, updates) {
  const current = await getNotificationSettings(userId);
  const next = { ...current };
  for (const key of Object.keys(NOTIFICATION_SETTINGS_DEFAULTS)) {
    if (typeof updates[key] === 'boolean') next[key] = updates[key];
  }

  await db.query(
    `INSERT INTO notification_settings
       (user_id, calendar_enabled, friend_requests_enabled, club_posts_enabled, club_chat_enabled,
        club_invites_enabled, direct_messages_enabled, watch_parties_enabled)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       calendar_enabled = VALUES(calendar_enabled),
       friend_requests_enabled = VALUES(friend_requests_enabled),
       club_posts_enabled = VALUES(club_posts_enabled),
       club_chat_enabled = VALUES(club_chat_enabled),
       club_invites_enabled = VALUES(club_invites_enabled),
       direct_messages_enabled = VALUES(direct_messages_enabled),
       watch_parties_enabled = VALUES(watch_parties_enabled),
       updated_at = CURRENT_TIMESTAMP`,
    [
      userId,
      next.calendar_enabled,
      next.friend_requests_enabled,
      next.club_posts_enabled,
      next.club_chat_enabled,
      next.club_invites_enabled,
      next.direct_messages_enabled,
      next.watch_parties_enabled
    ]
  );

  return next;
}

async function isNotificationSettingEnabled(userId, category) {
  const column = SETTING_COLUMN_BY_CATEGORY[category];
  if (!column) return true;

  try {
    const [rows] = await db.query(
      `SELECT ${column} AS enabled FROM notification_settings WHERE user_id = ? LIMIT 1`,
      [userId]
    );
    if (rows.length === 0) return true;
    return Boolean(Number(rows[0].enabled));
  } catch (error) {
    logger.warn('⚠️ No se pudieron leer las preferencias de notificación:', error.message);
    return true;
  }
}

function resolveNotificationUrl(link) {
  const base = getAppBaseUrl();
  if (!link) return base;
  if (/^https?:\/\//i.test(link)) return link;
  return `${base}${String(link).replace(/^\/+/, '')}`;
}

// Idioma del destinatario, con caché en memoria para no golpear la DB en cada
// notificación. Best-effort: si falla, cae al idioma por defecto.
const languageCache = new Map();
const LANGUAGE_CACHE_TTL_MS = 5 * 60 * 1000;

async function getUserLanguage(userId) {
  const cached = languageCache.get(userId);
  if (cached && Date.now() - cached.at < LANGUAGE_CACHE_TTL_MS) return cached.language;

  try {
    const [rows] = await db.query(
      'SELECT language FROM user_profiles WHERE user_id = ? LIMIT 1',
      [userId]
    );
    const language = normalizeLanguage(rows[0]?.language);
    languageCache.set(userId, { language, at: Date.now() });
    return language;
  } catch (error) {
    logger.warn('⚠️ No se pudo obtener el idioma del usuario:', error.message);
    return normalizeLanguage(null);
  }
}

function clearLanguageCache(userId) {
  languageCache.delete(userId);
}

// notifications.title es VARCHAR(150) y body VARCHAR(500). Un título con el
// nombre de un anime (hasta 255) o un cuerpo largo hacían fallar el INSERT en
// modo estricto y la notificación se perdía en silencio. Los recortamos.
const TITLE_MAX = 150;
const BODY_MAX = 500;

function clampText(value, max) {
  if (value === null || value === undefined) return '';
  const text = String(value);
  return text.length > max ? text.slice(0, max) : text;
}

// Resuelve el avatar del actor para usarlo como ícono del push (estilo
// WhatsApp). Es best-effort: si falla, el Service Worker usa el ícono de la app.
async function fetchActorAvatar(actorId) {
  if (!actorId) return null;
  try {
    const [rows] = await db.query(
      'SELECT avatar_url FROM user_profiles WHERE user_id = ? LIMIT 1',
      [actorId]
    );
    return rows[0]?.avatar_url || null;
  } catch (error) {
    logger.warn('⚠️ No se pudo obtener el avatar del actor para el push:', error.message);
    return null;
  }
}

async function fetchClubAvatar(clubId) {
  if (!clubId) return null;
  try {
    const [rows] = await db.query(
      'SELECT avatar_url FROM clubs WHERE id = ? LIMIT 1',
      [clubId]
    );
    return rows[0]?.avatar_url || null;
  } catch (error) {
    logger.warn('⚠️ No se pudo obtener el avatar del club para el push:', error.message);
    return null;
  }
}

function getPublicMediaOrigin() {
  const raw = (process.env.PUBLIC_API_URL || process.env.RENDER_EXTERNAL_URL || '').trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return url.origin;
  } catch {
    return null;
  }
}

// Las fotos subidas se guardan como rutas relativas (/uploads/...). Para que
// el sistema operativo pueda mostrarlas en el push hay que enviarlas absolutas
// apuntando al backend, no al frontend.
function resolvePushIconUrl(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/')) {
    const origin = getPublicMediaOrigin();
    if (!origin) return null;
    return `${origin}${trimmed}`;
  }
  return null;
}

async function resolvePushIcon(input) {
  if (input.icon) {
    const resolved = resolvePushIconUrl(input.icon);
    if (resolved) return resolved;
  }

  if (CLUB_NOTIFICATION_TYPES.has(input.type) && input.clubId) {
    const clubAvatar = await fetchClubAvatar(input.clubId);
    const resolved = resolvePushIconUrl(clubAvatar);
    if (resolved) return resolved;
  }

  if (input.actorId) {
    const actorAvatar = await fetchActorAvatar(input.actorId);
    const resolved = resolvePushIconUrl(actorAvatar);
    if (resolved) return resolved;
  }

  return null;
}

async function createNotification(input) {
  const {
    userId,
    actorId = null,
    type,
    link = null,
    animeId = null,
    clubId = null,
    count = 1
  } = input;
  const title = clampText(input.title, TITLE_MAX);
  const body = clampText(input.body, BODY_MAX);

  const [result] = await db.query(
    `INSERT INTO notifications (user_id, actor_id, type, title, body, link, anime_id, club_id, count)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [userId, actorId, type, title, body, link, animeId, clubId, count]
  );

  return {
    id: result.insertId,
    userId,
    actorId,
    type,
    title,
    body,
    link,
    animeId,
    clubId,
    count
  };
}

// Agrupa mensajes privados consecutivos del mismo remitente en una sola
// notificación sin leer (estilo WhatsApp): actualiza la vista previa y sube el
// contador en vez de crear una fila nueva por cada mensaje.
async function upsertDirectMessageNotification(input) {
  const { userId, actorId } = input;

  const [existing] = await db.query(
    `SELECT id, count FROM notifications
     WHERE user_id = ? AND actor_id = ? AND type = 'direct_message' AND read_at IS NULL
     ORDER BY id DESC LIMIT 1`,
    [userId, actorId]
  );

  if (existing.length > 0) {
    const nextCount = Number(existing[0].count || 1) + 1;
    await db.query(
      `UPDATE notifications
       SET body = ?, link = ?, count = ?, created_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [clampText(input.body, BODY_MAX), input.link || null, nextCount, existing[0].id]
    );
    return {
      id: existing[0].id,
      userId,
      actorId,
      type: 'direct_message',
      title: clampText(input.title, TITLE_MAX),
      body: clampText(input.body, BODY_MAX),
      link: input.link || null,
      count: nextCount,
      grouped: true
    };
  }

  return createNotification({ ...input, count: 1 });
}

async function notifyUser(input) {
  const category = NOTIFICATION_CATEGORY_BY_TYPE[input.type];
  if (category) {
    const enabled = await isNotificationSettingEnabled(input.userId, category);
    if (!enabled) return null;
  }

  // Traducimos el título/cuerpo al idioma del destinatario si el llamador pasó
  // claves (titleKey/bodyKey) en vez de texto ya armado.
  let resolved = input;
  if (input.titleKey || input.bodyKey) {
    const language = await getUserLanguage(input.userId);
    resolved = {
      ...input,
      title: input.titleKey ? t(language, input.titleKey, input.params) : input.title,
      body: input.bodyKey ? t(language, input.bodyKey, input.params) : input.body
    };
  }

  const notification = resolved.group
    ? await upsertDirectMessageNotification(resolved)
    : await createNotification(resolved);

  // El push puede apuntar a un destino distinto del enlace in-app (p. ej. el
  // calendario enlaza la vista de calendario dentro de la app, pero el push
  // abre el servicio de streaming cuando está disponible).
  const targetUrl = resolveNotificationUrl(input.pushUrl || input.link);

  // Tag estable por hilo: en mensajes privados permite que el sistema operativo
  // colapse notificaciones repetidas del mismo remitente.
  const defaultTag = input.type === 'direct_message' && input.actorId
    ? `direct_message-${input.actorId}`
    : `${input.type}-${notification.id}`;

  const payload = {
    title: notification.title,
    body: notification.body,
    tag: input.tag || defaultTag,
    targetUrl,
    fallbackUrl: targetUrl,
    data: {
      type: input.type,
      notificationId: notification.id,
      actorId: input.actorId || null,
      animeId: input.animeId || null,
      clubId: input.clubId || null,
      ...(input.data || {})
    }
  };

  // El push se intenta sin bloquear ni hacer fallar la acción principal.
  (async () => {
    const icon = await resolvePushIcon(input);
    if (icon) payload.icon = icon;
    await pushNotificationService.sendPushToUser(input.userId, payload);
  })().catch((error) => {
    logger.warn('⚠️ No se pudo enviar push de notificación:', error.message);
  });

  return notification;
}

module.exports = {
  NOTIFICATION_SETTINGS_DEFAULTS,
  NOTIFICATION_CATEGORY_BY_TYPE,
  TITLE_MAX,
  BODY_MAX,
  clampText,
  getNotificationSettings,
  updateNotificationSettings,
  isNotificationSettingEnabled,
  createNotification,
  upsertDirectMessageNotification,
  notifyUser,
  getUserLanguage,
  clearLanguageCache,
  resolveNotificationUrl,
  resolvePushIconUrl,
  resolvePushIcon
};
