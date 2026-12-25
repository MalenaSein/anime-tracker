const fetch = require('node-fetch');

// ============================================
// SERVICIO PARA OBTENER DATOS DE ANIME
// ============================================
// AniList es la fuente principal (búsqueda más confiable y sin rate limit
// tan agresivo). Jikan/MyAnimeList queda como fallback.

async function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

function joinGenres(genres) {
  if (!Array.isArray(genres)) return null;
  const clean = genres
    .map((genre) => (typeof genre === 'string' ? genre.trim() : ''))
    .filter(Boolean);
  if (clean.length === 0) return null;
  return clean.join(', ').slice(0, 255);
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
        }
      }
    `;

    const response = await fetchWithTimeout('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables: { search: nombreAnime } })
    });

    if (!response.ok) return null;

    const data = await response.json();
    const media = data.data?.Media;
    if (!media) return null;

    return {
      imagen_url: media.coverImage?.extraLarge || media.coverImage?.large || null,
      generos: joinGenres(media.genres)
    };
  } catch (error) {
    console.error('❌ Error obteniendo datos de AniList:', error.message);
    return null;
  }
}

async function obtenerDatosJikan(nombreAnime) {
  try {
    const searchUrl = `https://api.jikan.moe/v4/anime?q=${encodeURIComponent(nombreAnime)}&limit=1`;
    const response = await fetchWithTimeout(searchUrl);

    if (!response.ok) return null;

    const data = await response.json();
    const anime = data.data?.[0];
    if (!anime) return null;

    return {
      imagen_url: anime.images?.jpg?.large_image_url || anime.images?.jpg?.image_url || null,
      generos: joinGenres((anime.genres || []).map((genre) => genre?.name))
    };
  } catch (error) {
    console.error('❌ Error obteniendo datos de Jikan:', error.message);
    return null;
  }
}

/**
 * Busca un anime y retorna su portada y géneros.
 * @param {string} nombreAnime - Nombre del anime a buscar
 * @returns {Promise<{imagen_url: string|null, generos: string|null}|null>}
 */
async function obtenerDatosAnime(nombreAnime) {
  console.log(`🔍 Buscando datos para: ${nombreAnime}`);

  const aniListData = await obtenerDatosAniList(nombreAnime);
  if (aniListData && (aniListData.imagen_url || aniListData.generos)) {
    console.log(`✅ Datos encontrados (AniList): ${aniListData.imagen_url || 'sin portada'}`);
    return aniListData;
  }

  const jikanData = await obtenerDatosJikan(nombreAnime);
  if (jikanData && (jikanData.imagen_url || jikanData.generos)) {
    console.log(`✅ Datos encontrados (Jikan): ${jikanData.imagen_url || 'sin portada'}`);
    return jikanData;
  }

  console.log('⚠️ No se encontraron datos para este anime');
  return null;
}

/**
 * Busca un anime y retorna la URL de su portada.
 * @param {string} nombreAnime - Nombre del anime a buscar
 * @returns {Promise<string|null>} - URL de la imagen o null si no se encuentra
 */
async function obtenerImagenAnime(nombreAnime) {
  const data = await obtenerDatosAnime(nombreAnime);
  return data?.imagen_url || null;
}

/**
 * Imagen por defecto si no se encuentra ninguna
 */
function obtenerImagenPorDefecto() {
  return 'https://placehold.co/225x350/9333ea/ffffff?text=Anime';
}

module.exports = {
  obtenerDatosAnime,
  obtenerImagenAnime,
  obtenerImagenPorDefecto
};
