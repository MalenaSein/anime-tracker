const fetch = require('node-fetch');
const logger = require('../utils/logger');

// ============================================
// SERVICIO PARA OBTENER DATOS DE ANIME
// ============================================
// AniList es la fuente principal (búsqueda más confiable y sin rate limit
// tan agresivo). Kitsu queda como fallback cuando AniList no encuentra el título.

async function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);
const MAX_RETRIES = 2;
const MAX_RETRY_DELAY_MS = 2000;

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function parseRetryAfterMs(value) {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(seconds * 1000, MAX_RETRY_DELAY_MS);
  }
  const timestamp = Date.parse(value);
  if (!Number.isNaN(timestamp)) {
    return Math.min(Math.max(timestamp - Date.now(), 0), MAX_RETRY_DELAY_MS);
  }
  return null;
}

// Reintenta respuestas transitorias de las APIs externas (429, 5xx) con espera
// corta. Los timeouts de red no se reintentan acá: el scheduler volverá a
// intentar más tarde sin duplicar el tiempo de espera por anime.
async function fetchWithRetries(url, options = {}, timeoutMs = 8000) {
  for (let attempt = 0; ; attempt += 1) {
    const response = await fetchWithTimeout(url, options, timeoutMs);
    if (response.ok || !RETRYABLE_STATUSES.has(response.status) || attempt >= MAX_RETRIES) {
      return response;
    }
    const retryAfter = parseRetryAfterMs(response.headers?.get?.('retry-after'));
    const waitMs = retryAfter ?? Math.min(400 * (2 ** attempt), MAX_RETRY_DELAY_MS);
    logger.warn(`⚠️ API externa respondió ${response.status}; reintentando en ${waitMs}ms`);
    await delay(waitMs);
  }
}

function joinGenres(genres) {
  if (!Array.isArray(genres)) return null;
  const clean = genres
    .map((genre) => (typeof genre === 'string' ? genre.trim() : ''))
    .filter(Boolean);
  if (clean.length === 0) return null;

  const selected = [];
  let length = 0;
  for (const genre of clean) {
    const extra = (selected.length > 0 ? 2 : 0) + genre.length;
    if (length + extra > 255) break;
    selected.push(genre);
    length += extra;
  }
  return selected.length > 0 ? selected.join(', ') : null;
}

const SEASONS = ['WINTER', 'SPRING', 'SUMMER', 'FALL'];

// Deriva la temporada de anime (trimestre) a partir de una fecha ISO.
function seasonFromDate(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return { season: SEASONS[Math.floor(date.getUTCMonth() / 3)], year: date.getUTCFullYear() };
}

async function obtenerDatosAniList(nombreAnime) {
  try {
    const query = `
      query ($search: String) {
        Media(search: $search, type: ANIME) {
          coverImage {
            extraLarge
            large
          }
          genres
          season
          seasonYear
        }
      }
    `;

    const response = await fetchWithRetries('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables: { search: nombreAnime } })
    });

    if (!response.ok) {
      return { data: null, transient: RETRYABLE_STATUSES.has(response.status) };
    }

    const data = await response.json();
    const media = data.data?.Media;
    if (!media) return { data: null, transient: false };

    return {
      data: {
        imagen_url: media.coverImage?.extraLarge || media.coverImage?.large || null,
        generos: joinGenres(media.genres),
        season: media.season || null,
        season_year: Number.isFinite(media.seasonYear) ? media.seasonYear : null
      },
      transient: false
    };
  } catch (error) {
    logger.error('❌ Error obteniendo datos de AniList:', error.message);
    return { data: null, transient: true };
  }
}

async function obtenerDatosKitsu(nombreAnime) {
  try {
    const searchUrl =
      `https://kitsu.io/api/edge/anime?filter[text]=${encodeURIComponent(nombreAnime)}` +
      '&page[limit]=1&include=categories';
    const response = await fetchWithRetries(searchUrl, {
      headers: {
        Accept: 'application/vnd.api+json',
        'User-Agent': 'anime-tracker/2.0 (+https://github.com/MalenaSein/anime-tracker)'
      }
    });

    if (!response.ok) {
      return { data: null, transient: RETRYABLE_STATUSES.has(response.status) };
    }

    const payload = await response.json();
    const anime = payload.data?.[0];
    if (!anime) return { data: null, transient: false };

    const attributes = anime.attributes || {};
    const airedSeason = seasonFromDate(attributes.startDate);
    const included = Array.isArray(payload.included) ? payload.included : [];
    const genres = included
      .filter((item) => item?.type === 'categories')
      .map((item) => item.attributes?.title);

    return {
      data: {
        imagen_url:
          attributes.posterImage?.large ||
          attributes.posterImage?.original ||
          attributes.posterImage?.medium ||
          null,
        generos: joinGenres(genres),
        season: airedSeason?.season || null,
        season_year: airedSeason?.year || null
      },
      transient: false
    };
  } catch (error) {
    logger.error('❌ Error obteniendo datos de Kitsu:', error.message);
    return { data: null, transient: true };
  }
}

/**
 * Busca un anime y retorna su portada y géneros.
 * @param {string} nombreAnime - Nombre del anime a buscar
 * @returns {Promise<{imagen_url: string|null, generos: string|null}|null>}
 */
async function obtenerDatosAnime(nombreAnime) {
  logger.debug(`Buscando datos para: ${nombreAnime}`);

  let transient = false;

  const aniListResult = await obtenerDatosAniList(nombreAnime);
  if (aniListResult.data && (aniListResult.data.imagen_url || aniListResult.data.generos)) {
    logger.debug('Datos encontrados (AniList)');
    return aniListResult.data;
  }
  transient = transient || aniListResult.transient;

  const kitsuResult = await obtenerDatosKitsu(nombreAnime);
  if (kitsuResult.data && (kitsuResult.data.imagen_url || kitsuResult.data.generos)) {
    logger.debug('Datos encontrados (Kitsu)');
    return kitsuResult.data;
  }
  transient = transient || kitsuResult.transient;

  if (transient) {
    logger.warn(`⚠️ No se pudieron consultar las APIs para "${nombreAnime}"; se reintentará`);
    return null;
  }

  logger.debug('No se encontraron datos para este anime');
  return { imagen_url: null, generos: null, season: null, season_year: null, notFound: true };
}

/**
 * Imagen por defecto si no se encuentra ninguna
 */
function obtenerImagenPorDefecto() {
  return 'https://placehold.co/225x350/9333ea/ffffff?text=Anime';
}

// ============================================
// BÚSQUEDA DE ANIMES (sección de búsqueda)
// ============================================
// Devuelve una lista de resultados con portada, puntuación, géneros, etc.
// Cachea por término para no golpear AniList/Jikan con cada tecla.

const SEARCH_CACHE_TTL_MS = 5 * 60 * 1000;
const SEARCH_CACHE_MAX = 200;
const searchCache = new Map();

function stripHtml(text) {
  if (!text || typeof text !== 'string') return null;
  const clean = text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  return clean ? clean.slice(0, 400) : null;
}

function normalizeAniListMedia(media) {
  if (!media || !media.id) return null;
  const titulo = media.title?.romaji || media.title?.english || media.title?.native;
  if (!titulo) return null;

  return {
    external_id: `anilist:${media.id}`,
    titulo,
    titulo_alternativo: media.title?.english && media.title.english !== titulo ? media.title.english : null,
    imagen_url: media.coverImage?.extraLarge || media.coverImage?.large || null,
    puntuacion: Number.isFinite(media.averageScore) ? Math.round(media.averageScore) / 10 : null,
    popularidad: Number.isFinite(media.popularity) ? media.popularity : null,
    episodios: Number.isFinite(media.episodes) ? media.episodes : null,
    generos: joinGenres(media.genres),
    formato: media.format || null,
    estado: media.status || null,
    anio: Number.isFinite(media.seasonYear) ? media.seasonYear : null,
    descripcion: stripHtml(media.description)
  };
}

async function buscarAniList(term, perPage) {
  try {
    const query = `
      query ($search: String, $perPage: Int) {
        Page(page: 1, perPage: $perPage) {
          media(search: $search, type: ANIME, sort: SEARCH_MATCH) {
            id
            title { romaji english native }
            coverImage { extraLarge large }
            averageScore
            popularity
            episodes
            genres
            format
            status
            seasonYear
            description(asHtml: false)
          }
        }
      }
    `;

    const response = await fetchWithTimeout('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables: { search: term, perPage } })
    });

    if (!response.ok) return null;

    const data = await response.json();
    const media = data.data?.Page?.media;
    if (!Array.isArray(media)) return null;

    return media.map(normalizeAniListMedia).filter(Boolean);
  } catch (error) {
    logger.error('❌ Error buscando en AniList:', error.message);
    return null;
  }
}

async function buscarJikan(term, limit) {
  try {
    const url = `https://api.jikan.moe/v4/anime?q=${encodeURIComponent(term)}&limit=${limit}`;
    const response = await fetchWithTimeout(url, {}, 8000);

    if (!response.ok) return null;

    const data = await response.json();
    const list = data.data;
    if (!Array.isArray(list)) return null;

    return list
      .map((anime) => {
        const titulo = anime.title_english || anime.title || anime.title_japanese;
        if (!titulo) return null;

        return {
          external_id: `mal:${anime.mal_id}`,
          titulo,
          titulo_alternativo: anime.title && anime.title !== titulo ? anime.title : null,
          imagen_url: anime.images?.jpg?.large_image_url || anime.images?.jpg?.image_url || null,
          puntuacion: Number.isFinite(anime.score) ? anime.score : null,
          popularidad: Number.isFinite(anime.members) ? anime.members : null,
          episodios: Number.isFinite(anime.episodes) ? anime.episodes : null,
          generos: joinGenres((anime.genres || []).map((genre) => genre?.name)),
          formato: anime.type || null,
          estado: anime.status || null,
          anio: Number.isFinite(anime.year) ? anime.year : null,
          descripcion: stripHtml(anime.synopsis)
        };
      })
      .filter(Boolean);
  } catch (error) {
    logger.error('❌ Error buscando en Jikan:', error.message);
    return null;
  }
}

/**
 * Busca animes por término y devuelve resultados con metadatos.
 * @param {string} term - Término de búsqueda
 * @param {number} limit - Máximo de resultados
 * @returns {Promise<Array>} - Lista de resultados (puede estar vacía)
 */
async function buscarAnimes(term, limit = 12) {
  const cleaned = (term || '').trim();
  if (!cleaned) return [];

  const key = cleaned.toLowerCase();
  const cached = searchCache.get(key);
  if (cached && Date.now() - cached.at < SEARCH_CACHE_TTL_MS) {
    return cached.results;
  }

  let results = await buscarAniList(cleaned, limit);
  if (!results || results.length === 0) {
    results = await buscarJikan(cleaned, limit);
  }
  results = results || [];

  if (searchCache.size >= SEARCH_CACHE_MAX) {
    searchCache.delete(searchCache.keys().next().value);
  }
  searchCache.set(key, { at: Date.now(), results });

  return results;
}

module.exports = {
  obtenerDatosAnime,
  obtenerImagenPorDefecto,
  buscarAnimes,
  fetchWithTimeout,
  joinGenres,
  stripHtml
};
