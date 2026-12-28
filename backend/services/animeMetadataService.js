const fs = require('fs');
const path = require('path');
const db = require('../config/database');
const imageService = require('./imageService');
const logger = require('../utils/logger');

const DEFAULT_IMAGE_HOSTS = ['placehold.co', 'via.placeholder.com'];
const COVER_CONCURRENCY = Number(process.env.METADATA_CONCURRENCY) || 5;
const DEFAULT_ENRICH_LIMIT = 10;
const MAX_ENRICH_LIMIT = 50;
const SCHEDULER_BATCH_LIMIT = Number(process.env.METADATA_SCHEDULER_BATCH) || 20;
const COVER_FAILURE_TTL_MS = 5 * 60 * 1000;
const RETRY_BACKOFF_MINUTES = [5, 30, 120, 360, 1440];

const failedCoverNames = new Map();
let bundledCoversCache = null;

function isPlaceholderImage(url) {
  if (!url) return true;
  return DEFAULT_IMAGE_HOSTS.some((host) => url.includes(host));
}

function isMetadataMissing(row) {
  return isPlaceholderImage(row.imagen_url) || !row.generos;
}

function normalizeName(nombre) {
  return (nombre || '').trim().toLowerCase();
}

function isRetryDue(row, now = Date.now()) {
  if (!row.metadata_retry_at) return true;
  const retryAt = row.metadata_retry_at instanceof Date
    ? row.metadata_retry_at.getTime()
    : new Date(row.metadata_retry_at).getTime();
  return Number.isNaN(retryAt) || retryAt <= now;
}

function retryDelayMinutes(attempts) {
  const index = Math.min(Math.max(Number(attempts) - 1, 0), RETRY_BACKOFF_MINUTES.length - 1);
  return RETRY_BACKOFF_MINUTES[index];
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

function getBundledCovers() {
  if (!bundledCoversCache) {
    bundledCoversCache = loadBundledCovers();
  }
  return bundledCoversCache;
}

// Busca datos externos (portada + géneros + temporada) una sola vez. Nunca lanza.
async function fetchExternalMeta(nombre) {
  const key = normalizeName(nombre);
  if (!key) return { data: null, notFound: false };

  const failedAt = failedCoverNames.get(key);
  if (failedAt && Date.now() - failedAt < COVER_FAILURE_TTL_MS) {
    return { data: null, notFound: false };
  }

  try {
    const data = await imageService.obtenerDatosAnime(nombre.trim());
    if (data && (data.imagen_url || data.generos)) {
      failedCoverNames.delete(key);
      return { data, notFound: false };
    }
    if (data?.notFound) {
      failedCoverNames.set(key, Date.now());
      return { data: null, notFound: true };
    }
  } catch (error) {
    logger.warn(`⚠️ No se pudieron buscar datos para "${nombre}":`, error.message);
  }

  failedCoverNames.set(key, Date.now());
  return { data: null, notFound: false };
}

// Portada + géneros + temporada. Prefiere la portada incluida si existe, pero
// igual consulta AniList/Jikan para completar los géneros y la temporada.
async function resolveMeta(nombre) {
  const key = normalizeName(nombre);
  if (!key) {
    return { imagen_url: null, generos: null, season: null, season_year: null };
  }

  const bundled = getBundledCovers().get(key);
  const { data, notFound } = await fetchExternalMeta(nombre);

  return {
    imagen_url: data?.imagen_url || bundled || null,
    generos: data?.generos || null,
    season: data?.season || null,
    season_year: data?.season_year ?? null,
    notFound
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

async function processMissingRows(rows, limit, now = Date.now()) {
  const missing = rows.filter(isMetadataMissing);
  const due = missing.filter((row) => isRetryDue(row, now));
  const batch = due.slice(0, limit);

  let updated = 0;
  let processed = 0;
  let completed = 0;
  let failed = 0;
  const notFound = [];

  await processWithConcurrency(batch, COVER_CONCURRENCY, async (row) => {
    processed += 1;
    const meta = await resolveMeta(row.nombre);
    const updates = {};

    if (isPlaceholderImage(row.imagen_url) && meta.imagen_url) {
      updates.imagen_url = meta.imagen_url;
    }
    if (!row.generos && meta.generos) {
      updates.generos = meta.generos;
    }
    if (!row.season && meta.season) {
      updates.season = meta.season;
    }
    if (!row.season_year && meta.season_year) {
      updates.season_year = meta.season_year;
    }

    const changedFields = Object.keys(updates);
    const stillMissing = isMetadataMissing({ ...row, ...updates });

    if (changedFields.length === 0 && stillMissing) {
      const nextAttempts = (Number(row.metadata_attempts) || 0) + (meta.notFound ? 2 : 1);
      const retryMinutes = retryDelayMinutes(nextAttempts);
      await db.query(
        `UPDATE animes
         SET metadata_attempts = ?,
             metadata_retry_at = DATE_ADD(NOW(), INTERVAL ? MINUTE)
         WHERE id = ? AND user_id = ?`,
        [nextAttempts, retryMinutes, row.id, row.user_id]
      );
      row.metadata_attempts = nextAttempts;
      row.metadata_retry_at = new Date(now + retryMinutes * 60 * 1000);
      failed += 1;
      notFound.push(row.nombre);
      return;
    }

    if (!stillMissing) {
      const setClauses = changedFields.map((field) => `${field} = ?`);
      const params = changedFields.map((field) => updates[field]);
      setClauses.push(
        'metadata_attempts = 0',
        'metadata_retry_at = NULL',
        'updated_at = CURRENT_TIMESTAMP'
      );
      params.push(row.id, row.user_id);
      await db.query(
        `UPDATE animes SET ${setClauses.join(', ')} WHERE id = ? AND user_id = ?`,
        params
      );
      Object.assign(row, updates, { metadata_attempts: 0, metadata_retry_at: null });
      updated += 1;
      completed += 1;
      return;
    }

    // Encontró datos parciales (por ejemplo portada incluida pero sin géneros):
    // guarda lo obtenido y programa un reintento para el resto.
    const nextAttempts = (Number(row.metadata_attempts) || 0) + 1;
    const retryMinutes = retryDelayMinutes(nextAttempts);
    const setClauses = changedFields.map((field) => `${field} = ?`);
    const params = changedFields.map((field) => updates[field]);
    setClauses.push(
      'metadata_attempts = ?',
      'metadata_retry_at = DATE_ADD(NOW(), INTERVAL ? MINUTE)',
      'updated_at = CURRENT_TIMESTAMP'
    );
    params.push(nextAttempts, retryMinutes, row.id, row.user_id);
    await db.query(
      `UPDATE animes SET ${setClauses.join(', ')} WHERE id = ? AND user_id = ?`,
      params
    );
    Object.assign(row, updates, {
      metadata_attempts: nextAttempts,
      metadata_retry_at: new Date(now + retryMinutes * 60 * 1000)
    });
    updated += 1;
    failed += 1;
    notFound.push(row.nombre);
  });

  const remaining = rows.filter((row) => isMetadataMissing(row) && isRetryDue(row, now)).length;
  const scheduledRetries = rows.filter((row) => isMetadataMissing(row) && !isRetryDue(row, now)).length;

  return {
    total: rows.length,
    missing: missing.length,
    processed,
    updated,
    completed,
    failed,
    remaining,
    scheduledRetries,
    notFound
  };
}

async function enrichUserMissingAnimes(userId, { limit = DEFAULT_ENRICH_LIMIT } = {}) {
  const [rows] = await db.query(
    `SELECT id, user_id, nombre, imagen_url, generos, season, season_year,
            metadata_attempts, metadata_retry_at
     FROM animes
     WHERE user_id = ?
     ORDER BY id`,
    [userId]
  );
  return processMissingRows(rows, limit);
}

async function enrichAllMissingAnimes({ limit = SCHEDULER_BATCH_LIMIT } = {}) {
  const [rows] = await db.query(
    `SELECT id, user_id, nombre, imagen_url, generos, season, season_year,
            metadata_attempts, metadata_retry_at
     FROM animes
     WHERE (imagen_url IS NULL OR imagen_url = ''
            OR imagen_url LIKE '%placehold.co%'
            OR imagen_url LIKE '%via.placeholder.com%'
            OR generos IS NULL OR TRIM(generos) = '')
       AND (metadata_retry_at IS NULL OR metadata_retry_at <= NOW())
     ORDER BY id`,
    []
  );
  return processMissingRows(rows, limit);
}

module.exports = {
  DEFAULT_ENRICH_LIMIT,
  MAX_ENRICH_LIMIT,
  SCHEDULER_BATCH_LIMIT,
  isPlaceholderImage,
  isMetadataMissing,
  isRetryDue,
  retryDelayMinutes,
  resolveMeta,
  enrichUserMissingAnimes,
  enrichAllMissingAnimes,
  processWithConcurrency
};
