const fs = require('fs');
const path = require('path');
const db = require('../config/database');
const { obtenerDatosAnime, obtenerImagenPorDefecto, buscarAnimes } = require('../services/imageService');
const { normalizeAnimeImport } = require('../utils/animeImport');
const { sendDbErrorOr500 } = require('../utils/dbErrors');
const { awardXp, refreshDerivedStats, evaluateStatAchievements } = require('../services/xpService');
const logger = require('../utils/logger');
const {
  ESTADOS_ANIME,
  isNonEmptyString,
  toInteger,
  isValidEstado,
  isValidRating
} = require('../utils/validation');

const DEFAULT_IMAGE_HOSTS = ['placehold.co', 'via.placeholder.com'];

function isPlaceholderImage(url) {
  if (!url) return true;
  return DEFAULT_IMAGE_HOSTS.some((host) => url.includes(host));
}

// Portadas ya resueltas para la lista importada. Permite reparar
// los animes viejos sin hacer 134 búsquedas a AniList.
function loadBundledCovers() {
  try {
    const file = path.join(__dirname, '..', '..', 'imports', 'animes.json');
    if (!fs.existsSync(file)) return new Map();

    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    const map = new Map();

    for (const anime of data.animes || []) {
      if (anime?.nombre && anime?.imagen_url) {
        map.set(anime.nombre.trim().toLowerCase(), anime.imagen_url);
      }
    }

    return map;
  } catch (error) {
    logger.warn('⚠️ No se pudo leer imports/animes.json:', error.message);
    return new Map();
  }
}

let bundledCoversCache = null;
const failedCoverNames = new Map();
const COVER_FAILURE_TTL_MS = 5 * 60 * 1000;
const COVER_CONCURRENCY = 5;
const DEFAULT_ENRICH_LIMIT = 20;
const MAX_ENRICH_LIMIT = 50;

function getBundledCovers() {
  if (!bundledCoversCache) {
    bundledCoversCache = loadBundledCovers();
  }
  return bundledCoversCache;
}

// Busca datos externos (portada + géneros) una sola vez. Nunca lanza.
async function fetchExternalMeta(nombre) {
  const key = (nombre || '').trim().toLowerCase();
  if (!key) return null;

  const failedAt = failedCoverNames.get(key);
  if (failedAt && Date.now() - failedAt < COVER_FAILURE_TTL_MS) return null;

  try {
    const data = await obtenerDatosAnime(nombre.trim());
    if (data && (data.imagen_url || data.generos)) {
      failedCoverNames.delete(key);
      return data;
    }
  } catch (error) {
    logger.warn(`⚠️ No se pudieron buscar datos para "${nombre}":`, error.message);
  }

  failedCoverNames.set(key, Date.now());
  return null;
}

// Portada + géneros + temporada. Prefiere la portada incluida si existe, pero
// igual consulta AniList/Jikan para completar los géneros y la temporada.
async function resolveMeta(nombre) {
  const key = (nombre || '').trim().toLowerCase();
  if (!key) return { imagen_url: null, generos: null, season: null, season_year: null };

  const bundled = getBundledCovers().get(key);
  const meta = await fetchExternalMeta(nombre);

  return {
    imagen_url: meta?.imagen_url || bundled || null,
    generos: meta?.generos || null,
    season: meta?.season || null,
    season_year: meta?.season_year || null
  };
}

async function processWithConcurrency(items, limit, worker) {
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      await worker(items[index]);
    }
  });
  await Promise.all(runners);
}

// Recalcula contadores derivados y evalúa logros sin romper la respuesta HTTP.
async function syncUserStats(userId) {
  try {
    await refreshDerivedStats(userId);
    await evaluateStatAchievements(userId);
  } catch (error) {
    logger.warn('⚠️ No se pudieron actualizar las estadísticas del usuario:', error.message);
  }
}

// ============================================
// OBTENER TODOS LOS ANIMES DE UN USUARIO
// ============================================
exports.getAnimes = async (req, res) => {
  try {
    const userId = req.user.id;
    const [animes] = await db.query(
      'SELECT * FROM animes WHERE user_id = ? ORDER BY updated_at DESC',
      [userId]
    );
    res.json(animes);
  } catch (error) {
    logger.error('❌ Error obteniendo animes:', error);
    return sendDbErrorOr500(res, error);
  }
};

// ============================================
// BUSCAR ANIMES (sección de búsqueda)
// GET /api/animes/search?q=
// ============================================
exports.searchAnimes = async (req, res) => {
  try {
    const userId = req.user.id;
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    if (!isNonEmptyString(q)) {
      return res.status(400).json({ error: 'Escribí un término de búsqueda' });
    }
    if (q.length > 100) {
      return res.status(400).json({ error: 'El término de búsqueda no puede superar los 100 caracteres' });
    }

    const results = await buscarAnimes(q, 12);

    // Marcar qué resultados ya están en la lista del usuario.
    const [rows] = await db.query(
      'SELECT LOWER(TRIM(nombre)) AS nombre FROM animes WHERE user_id = ?',
      [userId]
    );
    const owned = new Set(rows.map((row) => row.nombre));
    const enriched = results.map((item) => ({
      ...item,
      en_lista: owned.has(item.titulo.trim().toLowerCase())
    }));

    res.json({ query: q, results: enriched });
  } catch (error) {
    logger.error('❌ Error buscando animes:', error);
    return sendDbErrorOr500(res, error);
  }
};

// ============================================
// CREAR UN NUEVO ANIME
// ============================================
exports.createAnime = async (req, res) => {
  try {
    const userId = req.user.id;
    const { nombre, tipo, capitulos_vistos, estado, calificacion, generos, nota: notaRaw } = req.body;

    if (!isNonEmptyString(nombre)) {
      return res.status(400).json({ error: 'El nombre del anime es obligatorio' });
    }
    if (nombre.trim().length > 255) {
      return res.status(400).json({ error: 'El nombre del anime no puede superar los 255 caracteres' });
    }
    if (tipo !== undefined && tipo !== null && typeof tipo === 'string' && tipo.trim().length > 50) {
      return res.status(400).json({ error: 'El tipo no puede superar los 50 caracteres' });
    }
    if (generos !== undefined && generos !== null && typeof generos !== 'string') {
      return res.status(400).json({ error: 'Los géneros deben ser texto' });
    }
    if (typeof generos === 'string' && generos.trim().length > 255) {
      return res.status(400).json({ error: 'Los géneros no pueden superar los 255 caracteres' });
    }

    const caps = capitulos_vistos === undefined ? 0 : toInteger(capitulos_vistos);
    if (caps === null || caps < 0) {
      return res.status(400).json({ error: 'Los capítulos vistos deben ser un número entero mayor o igual a 0' });
    }

    const estadoValido = estado === undefined
      ? 'viendo'
      : (isValidEstado(estado) ? estado : null);
    if (estadoValido === null) {
      return res.status(400).json({ error: `Estado inválido. Valores permitidos: ${ESTADOS_ANIME.join(', ')}` });
    }

    const normalizedCalificacion = calificacion === '' ? null : calificacion;
    if (!isValidRating(normalizedCalificacion)) {
      return res.status(400).json({ error: 'La calificación debe ser un entero entre 0 y 5' });
    }
    const calificacionValue = normalizedCalificacion === undefined ? null : normalizedCalificacion;

    const tipoValido = isNonEmptyString(tipo) ? tipo.trim() : 'Desconocido';
    const nombreAnime = nombre.trim();

    const [duplicates] = await db.query(
      'SELECT id FROM animes WHERE user_id = ? AND LOWER(TRIM(nombre)) = LOWER(?) LIMIT 1',
      [userId, nombreAnime]
    );
    if (duplicates.length > 0) {
      return res.status(409).json({ error: 'Ya tenés un anime con ese nombre en tu lista' });
    }

    const providedGeneros = isNonEmptyString(generos) ? generos.trim().slice(0, 255) : null;
    const nota = isNonEmptyString(notaRaw) ? notaRaw.trim().slice(0, 2000) : null;

    const meta = await resolveMeta(nombreAnime);

    const imagen_url = meta.imagen_url || obtenerImagenPorDefecto();
    const generosValue = providedGeneros || meta.generos || null;

    const [result] = await db.query(
      'INSERT INTO animes (user_id, nombre, imagen_url, tipo, capitulos_vistos, estado, calificacion, generos, nota, season, season_year) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [userId, nombreAnime, imagen_url, tipoValido, caps, estadoValido, calificacionValue, generosValue, nota, meta.season, meta.season_year]
    );

    const [newAnime] = await db.query(
      'SELECT * FROM animes WHERE id = ?',
      [result.insertId]
    );

    await syncUserStats(userId);
    logger.info('✅ Anime creado con ID:', result.insertId);
    res.status(201).json(newAnime[0]);
  } catch (error) {
    logger.error('❌ Error creando anime:', error);
    return sendDbErrorOr500(res, error);
  }
};

// ============================================
// ACTUALIZAR UN ANIME
// ============================================
exports.updateAnime = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const { nombre, capitulos_vistos, estado, calificacion, tipo, generos, nota } = req.body;

    const animeId = toInteger(id);
    if (animeId === null) {
      return res.status(400).json({ error: 'ID de anime inválido' });
    }

    if (nombre !== undefined && !isNonEmptyString(nombre)) {
      return res.status(400).json({ error: 'El nombre del anime no puede estar vacío' });
    }
    if (nombre !== undefined && nombre.trim().length > 255) {
      return res.status(400).json({ error: 'El nombre del anime no puede superar los 255 caracteres' });
    }
    if (tipo !== undefined && tipo !== null && typeof tipo === 'string' && tipo.trim().length > 50) {
      return res.status(400).json({ error: 'El tipo no puede superar los 50 caracteres' });
    }
    if (generos !== undefined && generos !== null && typeof generos !== 'string') {
      return res.status(400).json({ error: 'Los géneros deben ser texto' });
    }
    if (typeof generos === 'string' && generos.trim().length > 255) {
      return res.status(400).json({ error: 'Los géneros no pueden superar los 255 caracteres' });
    }
    if (nota !== undefined && nota !== null && typeof nota !== 'string') {
      return res.status(400).json({ error: 'La nota/reseña debe ser texto' });
    }
    if (typeof nota === 'string' && nota.trim().length > 2000) {
      return res.status(400).json({ error: 'La nota/reseña no puede superar los 2000 caracteres' });
    }
    const normalizedCalificacion = calificacion === '' ? null : calificacion;
    if (estado !== undefined && !isValidEstado(estado)) {
      return res.status(400).json({ error: `Estado inválido. Valores permitidos: ${ESTADOS_ANIME.join(', ')}` });
    }
    if (!isValidRating(normalizedCalificacion)) {
      return res.status(400).json({ error: 'La calificación debe ser un entero entre 0 y 5' });
    }
    if (capitulos_vistos !== undefined) {
      const caps = toInteger(capitulos_vistos);
      if (caps === null || caps < 0) {
        return res.status(400).json({ error: 'Los capítulos vistos deben ser un número entero mayor o igual a 0' });
      }
    }

    const [currentAnime] = await db.query(
      'SELECT * FROM animes WHERE id = ? AND user_id = ?',
      [animeId, userId]
    );

    if (currentAnime.length === 0) {
      return res.status(404).json({ error: 'Anime no encontrado' });
    }

    const current = currentAnime[0];

    const updatedNombre = nombre !== undefined ? nombre.trim() : current.nombre;
    const updatedTipo = tipo !== undefined ? (isNonEmptyString(tipo) ? tipo.trim() : 'Desconocido') : current.tipo;
    const updatedCaps = capitulos_vistos !== undefined ? toInteger(capitulos_vistos) : current.capitulos_vistos;
    const updatedEstado = estado !== undefined ? estado : current.estado;
    const updatedCalificacion = normalizedCalificacion !== undefined ? normalizedCalificacion : current.calificacion;

    let updatedImagen = current.imagen_url;
    let updatedGeneros = current.generos;
    let updatedNota = current.nota;
    let updatedSeason = current.season;
    let updatedSeasonYear = current.season_year;
    if (generos !== undefined) {
      updatedGeneros = isNonEmptyString(generos) ? generos.trim().slice(0, 255) : null;
    }
    if (nota !== undefined) {
      updatedNota = isNonEmptyString(nota) ? nota.trim().slice(0, 2000) : null;
    }
    const nameChanged = updatedNombre.trim().toLowerCase() !== (current.nombre || '').trim().toLowerCase();
    if (nameChanged) {
      const [duplicates] = await db.query(
        'SELECT id FROM animes WHERE user_id = ? AND LOWER(TRIM(nombre)) = LOWER(?) AND id <> ? LIMIT 1',
        [userId, updatedNombre, animeId]
      );
      if (duplicates.length > 0) {
        return res.status(409).json({ error: 'Ya tenés un anime con ese nombre en tu lista' });
      }
    }
    // Solo resolver portada/géneros/temporada cuando cambia el nombre: actualizar
    // capítulos/estado no debe esperar una búsqueda externa (AniList/Jikan).
    if (nameChanged) {
      const meta = await resolveMeta(updatedNombre);
      if (meta.imagen_url) updatedImagen = meta.imagen_url;
      if (generos === undefined && !updatedGeneros && meta.generos) {
        updatedGeneros = meta.generos;
      }
      if (meta.season) updatedSeason = meta.season;
      if (meta.season_year) updatedSeasonYear = meta.season_year;
    }

    const [result] = await db.query(
      `UPDATE animes
       SET nombre = ?, tipo = ?, capitulos_vistos = ?, estado = ?, calificacion = ?, imagen_url = ?, generos = ?, nota = ?, season = ?, season_year = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND user_id = ?`,
      [updatedNombre, updatedTipo, updatedCaps, updatedEstado, updatedCalificacion, updatedImagen, updatedGeneros, updatedNota, updatedSeason, updatedSeasonYear, animeId, userId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Anime no encontrado' });
    }

    const [updatedAnime] = await db.query(
      'SELECT * FROM animes WHERE id = ?',
      [animeId]
    );

    if (updatedEstado === 'completado' && current.estado !== 'completado') {
      await awardXp(userId, 'anime_completed', animeId);
    }
    const ratingChanged = normalizedCalificacion !== undefined
      && normalizedCalificacion !== null
      && Number.isInteger(Number(normalizedCalificacion))
      && Number(normalizedCalificacion) >= 1
      && Number(normalizedCalificacion) !== Number(current.calificacion);
    if (ratingChanged) {
      await awardXp(userId, 'anime_rated', animeId);
    }
    await syncUserStats(userId);

    res.json(updatedAnime[0]);
  } catch (error) {
    logger.error('❌ Error actualizando anime:', error);
    return sendDbErrorOr500(res, error);
  }
};

function markMetadataFailed(nombre) {
  const key = (nombre || '').trim().toLowerCase();
  if (key) failedCoverNames.set(key, Date.now());
}

function isMetadataFailed(nombre) {
  const key = (nombre || '').trim().toLowerCase();
  if (!key) return true;
  const failedAt = failedCoverNames.get(key);
  if (!failedAt) return false;
  if (Date.now() - failedAt < COVER_FAILURE_TTL_MS) return true;
  failedCoverNames.delete(key);
  return false;
}

function parseEnrichLimit(req) {
  const raw = req.body?.limit ?? req.query?.limit;
  const parsed = toInteger(raw);
  if (parsed === null || parsed < 1) return DEFAULT_ENRICH_LIMIT;
  return Math.min(parsed, MAX_ENRICH_LIMIT);
}

// Completa portada/géneros/temporada de los animes que los tengan faltantes.
// Procesa como máximo `limit` animes por llamada para no superar el timeout
// del cliente; el frontend repite la llamada hasta que `remaining` sea 0.
async function enrichMissingAnimes(userId, { limit = DEFAULT_ENRICH_LIMIT } = {}) {
  const [rows] = await db.query(
    'SELECT id, nombre, imagen_url, generos, season, season_year FROM animes WHERE user_id = ? ORDER BY id',
    [userId]
  );

  const missing = rows.filter((row) => isPlaceholderImage(row.imagen_url) || !row.generos);
  const pending = missing.filter((row) => !isMetadataFailed(row.nombre));
  const batch = pending.slice(0, limit);
  const notFound = [];

  let updated = 0;
  let processed = 0;

  await processWithConcurrency(batch, COVER_CONCURRENCY, async (row) => {
    processed += 1;
    const meta = await resolveMeta(row.nombre);
    const setClauses = [];
    const params = [];

    if (isPlaceholderImage(row.imagen_url) && meta.imagen_url) {
      setClauses.push('imagen_url = ?');
      params.push(meta.imagen_url);
    }
    if (!row.generos && meta.generos) {
      setClauses.push('generos = ?');
      params.push(meta.generos);
    }
    if (!row.season && meta.season) {
      setClauses.push('season = ?');
      params.push(meta.season);
    }
    if (!row.season_year && meta.season_year) {
      setClauses.push('season_year = ?');
      params.push(meta.season_year);
    }

    if (setClauses.length === 0) {
      markMetadataFailed(row.nombre);
      notFound.push(row.nombre);
      return;
    }

    setClauses.push('updated_at = CURRENT_TIMESTAMP');
    params.push(row.id, userId);
    await db.query(
      `UPDATE animes SET ${setClauses.join(', ')} WHERE id = ? AND user_id = ?`,
      params
    );
    updated += 1;
  });

  const remaining = rows.filter((row) => (
    (isPlaceholderImage(row.imagen_url) || !row.generos)
    && !isMetadataFailed(row.nombre)
  )).length;

  return {
    total: rows.length,
    missing: missing.length,
    processed,
    updated,
    remaining,
    notFound
  };
}

// ============================================
// ACTUALIZAR PORTADAS FALTANTES
// POST /api/animes/refresh-covers
// ============================================
exports.refreshCovers = async (req, res) => {
  try {
    const result = await enrichMissingAnimes(req.user.id, {
      limit: parseEnrichLimit(req)
    });
    res.json(result);
  } catch (error) {
    logger.error('❌ Error actualizando portadas:', error);
    return sendDbErrorOr500(res, error);
  }
};

// ============================================
// IMPORTAR ANIMES EN LOTE
// POST /api/animes/import
// ============================================
exports.importAnimes = async (req, res) => {
  let connection;

  try {
    const userId = req.user.id;
    const { animes, replace = false } = req.body;

    if (!Array.isArray(animes) || animes.length === 0) {
      return res.status(400).json({ error: 'Debés enviar una lista de animes' });
    }
    if (animes.length > 500) {
      return res.status(400).json({ error: 'El máximo es 500 animes por importación' });
    }
    if (typeof replace !== 'boolean') {
      return res.status(400).json({ error: 'replace debe ser booleano' });
    }

    const prepared = [];
    const errors = [];

    for (let index = 0; index < animes.length; index += 1) {
      const normalized = normalizeAnimeImport(animes[index]);
      if (!normalized.ok) {
        errors.push({ index, nombre: animes[index]?.nombre, error: normalized.error });
      } else {
        prepared.push({ anime: normalized.value, index });
      }
    }

    // Si se va a reemplazar la lista, todos los items deben ser válidos
    // para no borrar datos y quedarnos con una importación a medias.
    if (replace && errors.length > 0) {
      return res.status(400).json({
        error: 'Hay animes inválidos. Corregilos antes de reemplazar tu lista.',
        errors
      });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    const existingByName = new Map();
    const imported = [];
    let updated = 0;
    let deleted = 0;
    const imagenPorDefecto = obtenerImagenPorDefecto();

    if (replace) {
      const [deleteResult] = await connection.query(
        'DELETE FROM animes WHERE user_id = ?',
        [userId]
      );
      deleted = deleteResult.affectedRows;
    } else {
      const [existingRows] = await connection.query(
        'SELECT id, nombre FROM animes WHERE user_id = ?',
        [userId]
      );
      existingRows.forEach((row) => {
        existingByName.set(row.nombre.trim().toLowerCase(), row.id);
      });
    }

    for (const { anime, index } of prepared) {
      const key = anime.nombre.toLowerCase();
      const existingId = existingByName.get(key);

      if (existingId) {
        if (replace) {
          errors.push({ index, nombre: anime.nombre, error: 'Nombre duplicado en la lista', skipped: true });
          continue;
        }

        // Si ya existe, actualizamos la portada y/o los géneros (permite
        // reparar importaciones viejas hechas con el placeholder).
        if (anime.imagen_url || anime.generos) {
          await connection.query(
            `UPDATE animes
             SET imagen_url = COALESCE(?, imagen_url),
                 generos = COALESCE(?, generos),
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = ? AND user_id = ?`,
            [anime.imagen_url || null, anime.generos || null, existingId, userId]
          );
          updated += 1;
        } else {
          errors.push({ index, nombre: anime.nombre, error: 'Ya existe en tu lista', skipped: true });
        }
        continue;
      }

      const [result] = await connection.query(
        `INSERT INTO animes
          (user_id, nombre, imagen_url, tipo, capitulos_vistos, estado, calificacion, generos)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          userId,
          anime.nombre,
          anime.imagen_url || imagenPorDefecto,
          anime.tipo,
          anime.capitulos_vistos,
          anime.estado,
          anime.calificacion,
          anime.generos || null
        ]
      );

      existingByName.set(key, result.insertId);
      imported.push({ id: result.insertId, ...anime });
    }

    await connection.commit();

    // Enriquecer metadatos (géneros, temporada, portadas faltantes) después
    // del commit: una tanda acotada acá y el resto lo continúa el frontend
    // llamando a refresh-covers por lotes.
    let metaUpdated = 0;
    let metaRemaining = 0;
    try {
      const enrichment = await enrichMissingAnimes(userId, {
        limit: parseEnrichLimit(req)
      });
      metaUpdated = enrichment.updated;
      metaRemaining = enrichment.remaining;
    } catch (enrichError) {
      logger.warn('⚠️ No se pudieron completar los metadatos importados:', enrichError.message);
    }

    await syncUserStats(userId);

    res.json({
      imported: imported.length,
      updated,
      deleted,
      skipped: errors.filter((error) => error.skipped).length,
      failed: errors.filter((error) => !error.skipped).length,
      metaUpdated,
      metaRemaining,
      animes: imported,
      errors
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        logger.error('❌ Error haciendo rollback:', rollbackError.message);
      }
    }
    logger.error('❌ Error importando animes:', error);
    return sendDbErrorOr500(res, error);
  } finally {
    if (connection) connection.release();
  }
};

// ============================================
// ELIMINAR UN ANIME
// ============================================
exports.deleteAnime = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const animeId = toInteger(id);
    if (animeId === null) {
      return res.status(400).json({ error: 'ID de anime inválido' });
    }

    const [result] = await db.query(
      'DELETE FROM animes WHERE id = ? AND user_id = ?',
      [animeId, userId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Anime no encontrado' });
    }

    await syncUserStats(userId);
    res.json({ message: 'Anime eliminado exitosamente' });
  } catch (error) {
    logger.error('❌ Error eliminando anime:', error);
    return sendDbErrorOr500(res, error);
  }
};