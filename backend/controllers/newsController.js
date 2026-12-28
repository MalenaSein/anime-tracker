const logger = require('../utils/logger');
const { getNews } = require('../services/newsService');

// ============================================
// NOVEDADES (sección Novedades)
// GET /api/animes/news
// ============================================
// Feed dinámico con animes en emisión, próximas temporadas, próximos
// estrenos y anuncios. Los datos provienen de AniList/Jikan (con caché).
// Si las fuentes externas fallan, se responde con listas vacías para que
// el frontend muestre el estado de "sin novedades" en lugar de un error.
exports.getNews = async (req, res) => {
  try {
    const limit = 12;
    const news = await getNews(limit);
    res.json(news);
  } catch (error) {
    logger.error('❌ Error obteniendo novedades:', error);
    res.json({
      generatedAt: new Date().toISOString(),
      airing: [],
      upcomingSeasons: [],
      upcomingPremieres: [],
      announcements: []
    });
  }
};
