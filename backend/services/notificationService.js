const db = require('../config/database');
const { sendPushToUser } = require('./pushNotificationService');
const { getAppBaseUrl } = require('../utils/notificationLinks');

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
    console.warn('⚠️ No se pudo enviar push de notificación:', error.message);
  });

  return notification;
}

module.exports = { createNotification, notifyUser, resolveNotificationUrl };
