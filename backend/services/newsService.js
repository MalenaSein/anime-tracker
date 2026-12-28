const logger = require('../utils/logger');
const { fetchWithTimeout, joinGenres, stripHtml } = require('./imageService');

// ============================================
// SERVICIO DE NOVEDADES (sección Novedades)
// ============================================
// Fuente principal: AniList GraphQL (emisión actual, próximos estrenos y
// próximas temporadas). Fallback: Jikan/MyAnimeList. Todo el contenido es
// real; nunca se inventan títulos ni fechas. Los resultados se cachean para
// no golpear las APIs externas en cada visita.

const ANILIST_URL = 'https://graphql.anilist.co';
const JIKAN_URL = 'https://api.jikan.moe/v4';
const CACHE_TTL_MS = 30 * 60 * 1000;
const CACHE_MAX = 40;
// Token opcional de AniList. Con token el límite de peticiones es más alto
// (útil si la IP compartida de Render sufre 429).
const ANILIST_TOKEN = process.env.ANILIST_TOKEN;

const cache = new Map();

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Cachea el resultado de `producer` (que puede ser una promesa) durante
// CACHE_TTL_MS. Guarda la promesa para deduplicar llamadas concurrentes.
// Los resultados vacíos NO se cachean: si la API externa falla una vez, la
// próxima carga la vuelve a intentar en lugar de quedar vacía por 30 min.
function cached(key, producer) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < hit.ttl) return hit.value;

  const value = Promise.resolve()
    .then(producer)
    .then((result) => {
      const hasData = Array.isArray(result) && result.length > 0;
      if (!hasData) {
        cache.delete(key);
        return result;
      }
      if (cache.size >= CACHE_MAX) {
        cache.delete(cache.keys().next().value);
      }
      cache.set(key, { at: Date.now(), ttl: CACHE_TTL_MS, value: Promise.resolve(result) });
      return result;
    })
    .catch((error) => {
      cache.delete(key);
      throw error;
    });

  // Placeholder para deduplicar llamadas concurrentes mientras se resuelve.
  if (cache.size >= CACHE_MAX) {
    cache.delete(cache.keys().next().value);
  }
  cache.set(key, { at: Date.now(), ttl: CACHE_TTL_MS, value });
  return value;
}

function pickTitle(title) {
  return title?.romaji || title?.english || title?.native || null;
}

// Descarta contenido adulto (hentai) en las novedades.
function isAdultAniList(media) {
  if (media?.isAdult === true) return true;
  return Array.isArray(media?.genres) && media.genres.includes('Hentai');
}

function isAdultJikan(anime) {
  const genres = (anime?.genres || []).map((genre) => genre?.name);
  if (genres.includes('Hentai')) return true;
  return String(anime?.rating || '').startsWith('Rx');
}

function formatDate(date) {
  if (!date || !date.year) return null;
  const month = date.month ? String(date.month).padStart(2, '0') : null;
  const day = date.day ? String(date.day).padStart(2, '0') : null;
  if (month && day) return `${date.year}-${month}-${day}`;
  if (month) return `${date.year}-${month}`;
  return `${date.year}`;
}

function sourceLabel(externalId) {
  return String(externalId).startsWith('mal:') ? 'MyAnimeList' : 'AniList';
}

function aniListHeaders() {
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
  if (ANILIST_TOKEN) headers.Authorization = `Bearer ${ANILIST_TOKEN}`;
  return headers;
}

// Una sola consulta a AniList. Devuelve null si la respuesta no es OK, si
// AniList devuelve errores, o si no hay media. Nunca lanza.
async function requestAniList(query, variables) {
  const response = await fetchWithTimeout(ANILIST_URL, {
    method: 'POST',
    headers: aniListHeaders(),
    body: JSON.stringify({ query, variables })
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    logger.warn(`⚠️ AniList respondió ${response.status} (novedades). ${String(detail).slice(0, 200)}`);
    return null;
  }

  const data = await response.json();
  if (Array.isArray(data.errors) && data.errors.length > 0) {
    logger.warn('⚠️ AniList devolvió errores (novedades):', JSON.stringify(data.errors).slice(0, 300));
    return null;
  }

  const media = data.data?.Page?.media;
  return Array.isArray(media) ? media : null;
}

// Consulta a AniList con un reintento corto ante fallos transitorios
// (429, arranque en frío, red).
async function aniListPage(query, variables) {
  try {
    const first = await requestAniList(query, variables);
    if (first && first.length > 0) return first;
  } catch (error) {
    logger.error('❌ Error consultando AniList (novedades):', error.message);
  }

  try {
    await delay(500);
    const retry = await requestAniList(query, variables);
    return retry && retry.length > 0 ? retry : null;
  } catch (error) {
    logger.error('❌ Error consultando AniList en reintento (novedades):', error.message);
    return null;
  }
}

async function jikanSeason(path, limit) {
  try {
    const response = await fetchWithTimeout(`${JIKAN_URL}/seasons/${path}?limit=${limit}`, {}, 8000);

    if (!response.ok) return null;

    const data = await response.json();
    return Array.isArray(data.data) ? data.data : null;
  } catch (error) {
    logger.error(`❌ Error consultando Jikan (${path}):`, error.message);
    return null;
  }
}

function normalizeAiring(media) {
  const titulo = pickTitle(media?.title);
  if (!media?.id || !titulo || isAdultAniList(media)) return null;

  return {
    external_id: `anilist:${media.id}`,
    titulo,
    titulo_alternativo: media.title?.english && media.title.english !== titulo ? media.title.english : null,
    imagen_url: media.coverImage?.extraLarge || media.coverImage?.large || null,
    puntuacion: Number.isFinite(media.averageScore) ? Math.round(media.averageScore) / 10 : null,
    episodios: Number.isFinite(media.episodes) ? media.episodes : null,
    generos: joinGenres(media.genres),
    formato: media.format || null,
    estado: media.status || null,
    anio: Number.isFinite(media.seasonYear) ? media.seasonYear : null,
    descripcion: stripHtml(media.description),
    url: media.siteUrl || null,
    proximo_episodio: media.nextAiringEpisode
      ? {
        episodio: media.nextAiringEpisode.episode,
        fecha: media.nextAiringEpisode.airingAt
          ? new Date(media.nextAiringEpisode.airingAt * 1000).toISOString()
          : null
      }
      : null
  };
}

function normalizeUpcoming(media) {
  const titulo = pickTitle(media?.title);
  if (!media?.id || !titulo || isAdultAniList(media)) return null;

  const hasPrequel = (media.relations?.edges || [])
    .some((edge) => edge?.relationType === 'PREQUEL');

  return {
    external_id: `anilist:${media.id}`,
    titulo,
    titulo_alternativo: media.title?.english && media.title.english !== titulo ? media.title.english : null,
    imagen_url: media.coverImage?.extraLarge || media.coverImage?.large || null,
    puntuacion: Number.isFinite(media.averageScore) ? Math.round(media.averageScore) / 10 : null,
    episodios: Number.isFinite(media.episodes) ? media.episodes : null,
    generos: joinGenres(media.genres),
    formato: media.format || null,
    estado: media.status || null,
    anio: Number.isFinite(media.seasonYear)
      ? media.seasonYear
      : (Number.isFinite(media.startDate?.year) ? media.startDate.year : null),
    temporada: media.season || null,
    fecha_estreno: formatDate(media.startDate),
    tipo: hasPrequel ? 'temporada' : 'estreno',
    origen: media.source || null,
    descripcion: stripHtml(media.description),
    url: media.siteUrl || null
  };
}

function normalizeJikan(anime) {
  const titulo = anime?.title_english || anime?.title || anime?.title_japanese;
  if (!anime?.mal_id || !titulo || isAdultJikan(anime)) return null;

  return {
    external_id: `mal:${anime.mal_id}`,
    titulo,
    titulo_alternativo: anime.title && anime.title !== titulo ? anime.title : null,
    imagen_url: anime.images?.jpg?.large_image_url || anime.images?.jpg?.image_url || null,
    puntuacion: Number.isFinite(anime.score) ? anime.score : null,
    episodios: Number.isFinite(anime.episodes) ? anime.episodes : null,
    generos: joinGenres((anime.genres || []).map((genre) => genre?.name)),
    formato: anime.type || null,
    estado: anime.status || null,
    anio: Number.isFinite(anime.year) ? anime.year : null,
    temporada: null,
    fecha_estreno: anime.aired?.from ? String(anime.aired.from).slice(0, 10) : null,
    tipo: 'estreno',
    origen: anime.source || null,
    descripcion: stripHtml(anime.synopsis),
    url: anime.url || null,
    emision: anime.broadcast?.string || null
  };
}

const AIRING_QUERY = `
  query ($page: Int, $perPage: Int) {
    Page(page: $page, perPage: $perPage) {
      media(type: ANIME, status: RELEASING, sort: POPULARITY_DESC) {
        id
        title { romaji english native }
        coverImage { extraLarge large }
        averageScore
        episodes
        genres
        format
        status
        seasonYear
        isAdult
        description(asHtml: false)
        siteUrl
        nextAiringEpisode { episode airingAt }
      }
    }
  }
`;

const UPCOMING_QUERY = `
  query ($page: Int, $perPage: Int) {
    Page(page: $page, perPage: $perPage) {
      media(type: ANIME, status: NOT_YET_RELEASED, sort: POPULARITY_DESC) {
        id
        title { romaji english native }
        coverImage { extraLarge large }
        averageScore
        episodes
        genres
        format
        status
        seasonYear
        season
        isAdult
        startDate { year month day }
        description(asHtml: false)
        siteUrl
        source
        relations { edges { relationType } }
      }
    }
  }
`;

// Animes que se están emitiendo actualmente.
async function getAiring(limit = 12) {
  return cached(`airing:${limit}`, async () => {
    // Se pide de más porque el filtro de contenido adulto puede descartar items.
    const fetchLimit = Math.min(limit * 2, 50);
    const media = await aniListPage(AIRING_QUERY, { page: 1, perPage: fetchLimit });
    if (media && media.length > 0) {
      return media.map(normalizeAiring).filter(Boolean).slice(0, limit);
    }

    const jikan = await jikanSeason('now', fetchLimit);
    if (jikan && jikan.length > 0) {
      return jikan.map(normalizeJikan).filter(Boolean).slice(0, limit);
    }

    return [];
  });
}

// Próximos estrenos y próximas temporadas (animes aún no estrenados).
async function getUpcoming(limit = 18) {
  return cached(`upcoming:${limit}`, async () => {
    const fetchLimit = Math.min(limit * 2, 50);
    const media = await aniListPage(UPCOMING_QUERY, { page: 1, perPage: fetchLimit });
    if (media && media.length > 0) {
      return media.map(normalizeUpcoming).filter(Boolean).slice(0, limit);
    }

    const jikan = await jikanSeason('upcoming', fetchLimit);
    if (jikan && jikan.length > 0) {
      return jikan.map(normalizeJikan).filter(Boolean).slice(0, limit);
    }

    return [];
  });
}

function buildAnnouncements(items, limit) {
  return items.slice(0, limit).map((item) => ({
    external_id: item.external_id,
    titulo: item.titulo,
    imagen_url: item.imagen_url,
    descripcion: item.descripcion,
    origen: item.origen || null,
    formato: item.formato || null,
    fecha_estreno: item.fecha_estreno || null,
    tipo: item.tipo,
    fuente: sourceLabel(item.external_id),
    url: item.url || null
  }));
}

/**
 * Devuelve el feed completo de novedades.
 * @param {number} limit - Máximo de items por sección.
 * @returns {Promise<{generatedAt: string, airing: Array, upcomingSeasons: Array, upcomingPremieres: Array, announcements: Array}>}
 */
async function getNews(limit = 12) {
  // Secuencial (no Promise.all) para no disparar dos consultas simultáneas a
  // AniList y reducir el riesgo de rate limit (429).
  const airing = await getAiring(limit);
  const upcoming = await getUpcoming(limit * 2);

  const upcomingSeasons = upcoming.filter((item) => item.tipo === 'temporada').slice(0, limit);
  const upcomingPremieres = upcoming.filter((item) => item.tipo !== 'temporada').slice(0, limit);

  return {
    generatedAt: new Date().toISOString(),
    airing,
    upcomingSeasons,
    upcomingPremieres,
    announcements: buildAnnouncements(upcoming, limit)
  };
}

module.exports = {
  getNews,
  getAiring,
  getUpcoming
};
