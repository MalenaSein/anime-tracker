const db = require('../config/database');
const { toInteger, isValidHttpsUrl } = require('../utils/validation');
const { sendDbErrorOr500 } = require('../utils/dbErrors');
const { awardXp, recordActivity } = require('../services/xpService');
const logger = require('../utils/logger');

async function animeBelongsToUser(animeId, userId) {
  const [rows] = await db.query(
    'SELECT id FROM animes WHERE id = ? AND user_id = ?',
    [animeId, userId]
  );
  return rows.length > 0;
}

async function fetchStreaming(animeId) {
  const [rows] = await db.query(
    `SELECT ast.anime_id, ast.service_id, ast.url, ast.updated_at,
            ss.slug, ss.nombre AS service_nombre, ss.url_home
     FROM anime_streaming ast
     JOIN streaming_services ss ON ss.id = ast.service_id
     WHERE ast.anime_id = ?`,
    [animeId]
  );
  return rows.length > 0 ? rows[0] : null;
}

exports.getServices = async (req, res) => {
  try {
    const [services] = await db.query(
      'SELECT id, slug, nombre, url_home FROM streaming_services WHERE activo = TRUE ORDER BY nombre ASC'
    );
    res.json(services);
  } catch (error) {
    logger.error('❌ Error obteniendo servicios de streaming:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.getStreaming = async (req, res) => {
  try {
    const animeId = toInteger(req.params.id);
    if (animeId === null || animeId < 1) {
      return res.status(400).json({ error: 'ID de anime inválido' });
    }

    if (!(await animeBelongsToUser(animeId, req.user.id))) {
      return res.status(404).json({ error: 'Anime no encontrado' });
    }

    res.json(await fetchStreaming(animeId));
  } catch (error) {
    logger.error('❌ Error obteniendo streaming:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.setStreaming = async (req, res) => {
  try {
    const animeId = toInteger(req.params.id);
    if (animeId === null || animeId < 1) {
      return res.status(400).json({ error: 'ID de anime inválido' });
    }

    const serviceId = toInteger(req.body?.service_id);
    if (serviceId === null || serviceId < 1) {
      return res.status(400).json({ error: 'Servicio de streaming inválido' });
    }

    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    if (rawUrl && !isValidHttpsUrl(rawUrl)) {
      return res.status(400).json({ error: 'La URL debe ser https válida (máximo 500 caracteres)' });
    }

    if (!(await animeBelongsToUser(animeId, req.user.id))) {
      return res.status(404).json({ error: 'Anime no encontrado' });
    }

    const [services] = await db.query(
      'SELECT id FROM streaming_services WHERE id = ? AND activo = TRUE',
      [serviceId]
    );
    if (services.length === 0) {
      return res.status(404).json({ error: 'Servicio de streaming no encontrado' });
    }

    await db.query(
      `INSERT INTO anime_streaming (anime_id, service_id, url)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE service_id = VALUES(service_id), url = VALUES(url), updated_at = CURRENT_TIMESTAMP`,
      [animeId, serviceId, rawUrl]
    );
    await awardXp(req.user.id, 'streaming_set', animeId);
    await recordActivity(req.user.id);

    res.json(await fetchStreaming(animeId));
  } catch (error) {
    logger.error('❌ Error guardando streaming:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.deleteStreaming = async (req, res) => {
  try {
    const animeId = toInteger(req.params.id);
    if (animeId === null || animeId < 1) {
      return res.status(400).json({ error: 'ID de anime inválido' });
    }

    if (!(await animeBelongsToUser(animeId, req.user.id))) {
      return res.status(404).json({ error: 'Anime no encontrado' });
    }

    await db.query('DELETE FROM anime_streaming WHERE anime_id = ?', [animeId]);
    res.json({ message: 'Streaming eliminado' });
  } catch (error) {
    logger.error('❌ Error eliminando streaming:', error);
    return sendDbErrorOr500(res, error);
  }
};
