const express = require('express');
const router = express.Router();
const animeController = require('../controllers/animeController');
const ratingController = require('../controllers/ratingController');
const newsController = require('../controllers/newsController');
const authMiddleware = require('../middleware/authMiddleware');

// ============================================
// RUTAS DE ANIMES
// ============================================

// TODAS estas rutas requieren autenticación
// Por eso usamos authMiddleware antes de cada función
// Si el usuario no está logueado, el middleware rechaza la petición

// GET /api/animes
// Obtener todos los animes del usuario
router.get('/', authMiddleware, animeController.getAnimes);

// GET /api/animes/search?q=
// Buscar animes con puntuaciones y metadatos (AniList/Jikan)
router.get('/search', authMiddleware, animeController.searchAnimes);

// GET /api/animes/news
// Feed de novedades: en emisión, próximas temporadas, estrenos y anuncios
router.get('/news', authMiddleware, newsController.getNews);

// POST /api/animes
// Crear un nuevo anime
router.post('/', authMiddleware, animeController.createAnime);

// POST /api/animes/import
// Importar varios animes en lote
router.post('/import', authMiddleware, animeController.importAnimes);

// POST /api/animes/refresh-covers
// Completar portadas faltantes de animes existentes
router.post('/refresh-covers', authMiddleware, animeController.refreshCovers);

// GET /api/animes/:id/ratings
// Calificaciones por temporada y episodio del anime
router.get('/:id/ratings', authMiddleware, ratingController.getRatings);

// PUT /api/animes/:id/ratings
// Crear o actualizar una calificación de temporada/episodio
router.put('/:id/ratings', authMiddleware, ratingController.setRating);

// DELETE /api/animes/:id/ratings?temporada=1&episodio=2
// Eliminar una calificación de temporada/episodio
router.delete('/:id/ratings', authMiddleware, ratingController.deleteRating);

// PUT /api/animes/:id
// Actualizar un anime (capítulos, estado, calificación)
router.put('/:id', authMiddleware, animeController.updateAnime);

// DELETE /api/animes/:id
// Eliminar un anime
router.delete('/:id', authMiddleware, animeController.deleteAnime);

module.exports = router;