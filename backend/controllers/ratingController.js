const db = require('../config/database');
const { toInteger } = require('../utils/validation');
const { sendDbErrorOr500 } = require('../utils/dbErrors');
const { awardXp, recordActivity } = require('../services/xpService');
const logger = require('../utils/logger');

function parseTemporada(value) {
  const temporada = toInteger(value);
  if (temporada === null || temporada < 1 || temporada > 999) return null;
  return temporada;
}

function parseEpisodio(value) {
  if (value === undefined || value === null || value === '') return 0;
  const episodio = toInteger(value);
  if (episodio === null || episodio < 1 || episodio > 9999) return null;
  return episodio;
}

function parseCalificacion(value) {
  const calificacion = toInteger(value);
  if (calificacion === null || calificacion < 1 || calificacion > 5) return null;
  return calificacion;
}

async function animeBelongsToUser(animeId, userId) {
  const [rows] = await db.query(
    'SELECT id FROM animes WHERE id = ? AND user_id = ?',
    [animeId, userId]
  );
  return rows.length > 0;
}

async function fetchRatings(userId, animeId) {
  const [rows] = await db.query(
    `SELECT temporada, episodio, calificacion, updated_at
     FROM anime_ratings
     WHERE user_id = ? AND anime_id = ?
     ORDER BY temporada ASC, episodio ASC`,
    [userId, animeId]
  );

  const seasons = new Map();
  for (const row of rows) {
    if (!seasons.has(row.temporada)) {
      seasons.set(row.temporada, { temporada: row.temporada, calificacion: null, episodes: [] });
    }
    const season = seasons.get(row.temporada);
    if (row.episodio === 0) {
      season.calificacion = row.calificacion;
    } else {
      season.episodes.push({
        episodio: row.episodio,
        calificacion: row.calificacion,
        updated_at: row.updated_at
      });
    }
  }

  return Array.from(seasons.values());
}

exports.getRatings = async (req, res) => {
  try {
    const animeId = toInteger(req.params.id);
    if (animeId === null || animeId < 1) {
      return res.status(400).json({ error: 'ID de anime inválido' });
    }

    if (!(await animeBelongsToUser(animeId, req.user.id))) {
      return res.status(404).json({ error: 'Anime no encontrado' });
    }

    const ratings = await fetchRatings(req.user.id, animeId);
    res.json({ ratings });
  } catch (error) {
    logger.error('❌ Error obteniendo calificaciones:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.setRating = async (req, res) => {
  try {
    const animeId = toInteger(req.params.id);
    if (animeId === null || animeId < 1) {
      return res.status(400).json({ error: 'ID de anime inválido' });
    }

    const temporada = parseTemporada(req.body?.temporada);
    if (temporada === null) {
      return res.status(400).json({ error: 'La temporada debe ser un entero entre 1 y 999' });
    }

    const episodio = parseEpisodio(req.body?.episodio);
    if (episodio === null) {
      return res.status(400).json({ error: 'El episodio debe ser un entero entre 1 y 9999' });
    }

    const calificacion = parseCalificacion(req.body?.calificacion);
    if (calificacion === null) {
      return res.status(400).json({ error: 'La calificación debe ser un entero entre 1 y 5' });
    }

    if (!(await animeBelongsToUser(animeId, req.user.id))) {
      return res.status(404).json({ error: 'Anime no encontrado' });
    }

    await db.query(
      `INSERT INTO anime_ratings (user_id, anime_id, temporada, episodio, calificacion)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE calificacion = VALUES(calificacion), updated_at = CURRENT_TIMESTAMP`,
      [req.user.id, animeId, temporada, episodio, calificacion]
    );
    await awardXp(req.user.id, 'episode_rated', `${animeId}:${temporada}:${episodio}`);
    await recordActivity(req.user.id);

    const ratings = await fetchRatings(req.user.id, animeId);
    res.json({ ratings });
  } catch (error) {
    logger.error('❌ Error guardando calificación:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.deleteRating = async (req, res) => {
  try {
    const animeId = toInteger(req.params.id);
    if (animeId === null || animeId < 1) {
      return res.status(400).json({ error: 'ID de anime inválido' });
    }

    const temporada = parseTemporada(req.query.temporada);
    if (temporada === null) {
      return res.status(400).json({ error: 'La temporada debe ser un entero entre 1 y 999' });
    }

    const episodio = parseEpisodio(req.query.episodio);
    if (episodio === null) {
      return res.status(400).json({ error: 'El episodio debe ser un entero entre 1 y 9999' });
    }

    if (!(await animeBelongsToUser(animeId, req.user.id))) {
      return res.status(404).json({ error: 'Anime no encontrado' });
    }

    await db.query(
      'DELETE FROM anime_ratings WHERE user_id = ? AND anime_id = ? AND temporada = ? AND episodio = ?',
      [req.user.id, animeId, temporada, episodio]
    );

    const ratings = await fetchRatings(req.user.id, animeId);
    res.json({ ratings });
  } catch (error) {
    logger.error('❌ Error eliminando calificación:', error);
    return sendDbErrorOr500(res, error);
  }
};
