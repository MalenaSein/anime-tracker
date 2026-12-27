const db = require('../config/database');
const { sendPushToUser } = require('./pushNotificationService');
const { getAppBaseUrl } = require('../utils/notificationLinks');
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

async function createNotification({ userId, actorId = null, type, title, body, link = null }) {
  const [result] = await db.query(
    `INSERT INTO notifications (user_id, actor_id, type, title, body, link)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [userId, actorId, type, title, body, link]
  );

  return {
    id: result.insertId,
    userId,
    actorId,
    type,
    title,
    body,
    link
  };
}

async function notifyUser(input) {
  const category = NOTIFICATION_CATEGORY_BY_TYPE[input.type];
  if (category) {
    const enabled = await isNotificationSettingEnabled(input.userId, category);
    if (!enabled) return null;
  }

  const notification = await createNotification(input);
  const targetUrl = resolveNotificationUrl(input.link);

  // El push se intenta sin bloquear ni hacer fallar la acción principal.
  sendPushToUser(input.userId, {
    title: input.title,
    body: input.body,
    tag: `${input.type}-${notification.id}`,
    targetUrl,
    fallbackUrl: targetUrl,
    data: {
      type: input.type,
      notificationId: notification.id,
      actorId: input.actorId || null
    }
  }).catch((error) => {
    logger.warn('⚠️ No se pudo enviar push de notificación:', error.message);
  });

  return notification;
}

module.exports = {
  NOTIFICATION_SETTINGS_DEFAULTS,
  NOTIFICATION_CATEGORY_BY_TYPE,
  getNotificationSettings,
  updateNotificationSettings,
  isNotificationSettingEnabled,
  createNotification,
  notifyUser,
  resolveNotificationUrl
};
