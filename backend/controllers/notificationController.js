const db = require('../config/database');
const { toInteger } = require('../utils/validation');
const { sendDbErrorOr500 } = require('../utils/dbErrors');
const {
  NOTIFICATION_SETTINGS_DEFAULTS,
  getNotificationSettings,
  updateNotificationSettings
} = require('../services/notificationService');

exports.list = async (req, res) => {
  try {
    const userId = req.user.id;
    const [rows] = await db.query(
      `SELECT n.id, n.type, n.title, n.body, n.link, n.actor_id,
              n.read_at, n.created_at, u.username AS actor_username,
              p.avatar_url AS actor_avatar
       FROM notifications n
       LEFT JOIN usuarios u ON u.id = n.actor_id
       LEFT JOIN user_profiles p ON p.user_id = n.actor_id
       WHERE n.user_id = ?
       ORDER BY n.created_at DESC, n.id DESC
       LIMIT 30`,
      [userId]
    );
    const [counts] = await db.query(
      'SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND read_at IS NULL',
      [userId]
    );

    res.json({
      notifications: rows.map((row) => ({
        ...row,
        read: Boolean(row.read_at)
      })),
      unreadCount: Number(counts[0]?.count || 0)
    });
  } catch (error) {
    console.error('❌ Error listando notificaciones:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.getSettings = async (req, res) => {
  try {
    const settings = await getNotificationSettings(req.user.id);
    res.json({ settings });
  } catch (error) {
    console.error('❌ Error obteniendo preferencias de notificaciones:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.updateSettings = async (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const keys = Object.keys(NOTIFICATION_SETTINGS_DEFAULTS);
    const provided = keys.filter((key) => Object.prototype.hasOwnProperty.call(body, key));

    if (provided.length === 0) {
      return res.status(400).json({ error: 'No se recibieron preferencias de notificaciones' });
    }
    for (const key of provided) {
      if (typeof body[key] !== 'boolean') {
        return res.status(400).json({ error: `${key} debe ser booleano` });
      }
    }

    const settings = await updateNotificationSettings(req.user.id, body);
    res.json({ settings });
  } catch (error) {
    console.error('❌ Error actualizando preferencias de notificaciones:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.markRead = async (req, res) => {
  try {
    const notificationId = toInteger(req.params.id);
    if (notificationId === null) {
      return res.status(400).json({ error: 'Notificación inválida' });
    }

    await db.query(
      `UPDATE notifications
       SET read_at = COALESCE(read_at, NOW())
       WHERE id = ? AND user_id = ?`,
      [notificationId, req.user.id]
    );
    res.json({ ok: true });
  } catch (error) {
    console.error('❌ Error marcando notificación:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.markAllRead = async (req, res) => {
  try {
    await db.query(
      `UPDATE notifications
       SET read_at = NOW()
       WHERE user_id = ? AND read_at IS NULL`,
      [req.user.id]
    );
    res.json({ ok: true });
  } catch (error) {
    console.error('❌ Error marcando notificaciones:', error);
    return sendDbErrorOr500(res, error);
  }
};
