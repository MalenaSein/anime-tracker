const db = require('../config/database');
const { toInteger, isValidMinute } = require('../utils/validation');
const { sendDbErrorOr500 } = require('../utils/dbErrors');
const logger = require('../utils/logger');

// Tope de horarios por usuario para evitar abuso/almacenamiento ilimitado.
const MAX_SCHEDULES_PER_USER = 100;

// ============================================
// OBTENER TODOS LOS HORARIOS DE UN USUARIO
// ============================================
exports.getSchedules = async (req, res) => {
  try {
    const userId = req.user.id;

    const [schedules] = await db.query(
      `SELECT s.*, a.nombre as anime_nombre
       FROM schedules s
       JOIN animes a ON s.anime_id = a.id
       WHERE s.user_id = ?
       ORDER BY s.day, s.hour, s.minute`,
      [userId]
    );

    res.json(schedules);
  } catch (error) {
    logger.error('❌ Error obteniendo horarios:', error);
    return sendDbErrorOr500(res, error);
  }
};

// ============================================
// CREAR UN NUEVO HORARIO
// ============================================
exports.createSchedule = async (req, res) => {
  try {
    const userId = req.user.id;
    const {
      anime_id,
      day,
      hour,
      minute = 0,
      notification_enabled = true
    } = req.body;

    const animeId = toInteger(anime_id);
    const dayNumber = toInteger(day);
    const hourNumber = toInteger(hour);
    const minuteNumber = toInteger(minute);

    if (animeId === null || animeId <= 0) {
      return res.status(400).json({ error: 'Anime inválido' });
    }
    if (dayNumber === null || dayNumber < 0 || dayNumber > 6) {
      return res.status(400).json({ error: 'El día debe estar entre 0 (lunes) y 6 (domingo)' });
    }
    if (hourNumber === null || hourNumber < 0 || hourNumber > 23) {
      return res.status(400).json({ error: 'La hora debe estar entre 0 y 23' });
    }
    if (minuteNumber === null || !isValidMinute(minuteNumber)) {
      return res.status(400).json({ error: 'Los minutos deben ser 0, 15, 30 o 45' });
    }
    if (typeof notification_enabled !== 'boolean') {
      return res.status(400).json({ error: 'notification_enabled debe ser booleano' });
    }

    const [animeCheck] = await db.query(
      'SELECT id FROM animes WHERE id = ? AND user_id = ?',
      [animeId, userId]
    );

    if (animeCheck.length === 0) {
      return res.status(404).json({ error: 'Anime no encontrado' });
    }

    const [[{ total }]] = await db.query(
      'SELECT COUNT(*) AS total FROM schedules WHERE user_id = ?',
      [userId]
    );
    if (total >= MAX_SCHEDULES_PER_USER) {
      return res.status(409).json({
        error: `Alcanzaste el máximo de ${MAX_SCHEDULES_PER_USER} horarios`
      });
    }

    const [result] = await db.query(
      `INSERT INTO schedules (user_id, anime_id, day, hour, minute, notification_enabled)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [userId, animeId, dayNumber, hourNumber, minuteNumber, notification_enabled]
    );

    const [newSchedule] = await db.query(
      `SELECT s.*, a.nombre as anime_nombre
       FROM schedules s
       JOIN animes a ON s.anime_id = a.id
       WHERE s.id = ?`,
      [result.insertId]
    );

    res.status(201).json(newSchedule[0]);
  } catch (error) {
    logger.error('❌ Error creando horario:', error);

    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({
        error: 'Ya existe un horario para este anime en este momento'
      });
    }

    return sendDbErrorOr500(res, error);
  }
};
// ============================================
// ACTUALIZAR UN HORARIO
// ============================================
exports.updateSchedule = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const { anime_id, day, hour, minute, notification_enabled } = req.body || {};

    const scheduleId = toInteger(id);
    if (scheduleId === null) {
      return res.status(400).json({ error: 'ID de horario inválido' });
    }

    const [currentRows] = await db.query(
      'SELECT * FROM schedules WHERE id = ? AND user_id = ?',
      [scheduleId, userId]
    );
    if (currentRows.length === 0) {
      return res.status(404).json({ error: 'Horario no encontrado' });
    }
    const current = currentRows[0];

    let animeId = current.anime_id;
    if (anime_id !== undefined) {
      animeId = toInteger(anime_id);
      if (animeId === null || animeId <= 0) {
        return res.status(400).json({ error: 'Anime inválido' });
      }
      const [animeCheck] = await db.query(
        'SELECT id FROM animes WHERE id = ? AND user_id = ?',
        [animeId, userId]
      );
      if (animeCheck.length === 0) {
        return res.status(404).json({ error: 'Anime no encontrado' });
      }
    }

    let dayNumber = current.day;
    if (day !== undefined) {
      dayNumber = toInteger(day);
      if (dayNumber === null || dayNumber < 0 || dayNumber > 6) {
        return res.status(400).json({ error: 'El día debe estar entre 0 (lunes) y 6 (domingo)' });
      }
    }

    let hourNumber = current.hour;
    if (hour !== undefined) {
      hourNumber = toInteger(hour);
      if (hourNumber === null || hourNumber < 0 || hourNumber > 23) {
        return res.status(400).json({ error: 'La hora debe estar entre 0 y 23' });
      }
    }

    let minuteNumber = current.minute;
    if (minute !== undefined) {
      minuteNumber = toInteger(minute);
      if (minuteNumber === null || !isValidMinute(minuteNumber)) {
        return res.status(400).json({ error: 'Los minutos deben ser 0, 15, 30 o 45' });
      }
    }

    let notificationEnabled = current.notification_enabled;
    if (notification_enabled !== undefined) {
      if (typeof notification_enabled !== 'boolean') {
        return res.status(400).json({ error: 'notification_enabled debe ser booleano' });
      }
      notificationEnabled = notification_enabled;
    }

    try {
      await db.query(
        `UPDATE schedules
         SET anime_id = ?, day = ?, hour = ?, minute = ?, notification_enabled = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ? AND user_id = ?`,
        [animeId, dayNumber, hourNumber, minuteNumber, notificationEnabled, scheduleId, userId]
      );
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        return res.status(400).json({
          error: 'Ya existe un horario para este anime en este momento'
        });
      }
      throw error;
    }

    const [updatedSchedule] = await db.query(
      `SELECT s.*, a.nombre as anime_nombre
       FROM schedules s
       JOIN animes a ON s.anime_id = a.id
       WHERE s.id = ?`,
      [scheduleId]
    );

    res.json(updatedSchedule[0]);
  } catch (error) {
    logger.error('❌ Error actualizando horario:', error);
    return sendDbErrorOr500(res, error);
  }
};

// ============================================
// ELIMINAR UN HORARIO
// ============================================
exports.deleteSchedule = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const scheduleId = toInteger(id);
    if (scheduleId === null) {
      return res.status(400).json({ error: 'ID de horario inválido' });
    }

    const [result] = await db.query(
      'DELETE FROM schedules WHERE id = ? AND user_id = ?',
      [scheduleId, userId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Horario no encontrado' });
    }

    res.json({ message: 'Horario eliminado exitosamente' });
  } catch (error) {
    logger.error('❌ Error eliminando horario:', error);
    return sendDbErrorOr500(res, error);
  }
};