const test = require('node:test');
const assert = require('node:assert/strict');
const newsService = require('../services/newsService');

let newsImpl = async () => ({
  generatedAt: '2026-01-01T00:00:00.000Z',
  airing: [{ external_id: 'anilist:1', titulo: 'En emisión' }],
  upcomingSeasons: [{ external_id: 'anilist:2', titulo: 'Próxima temporada', tipo: 'temporada' }],
  upcomingPremieres: [{ external_id: 'anilist:3', titulo: 'Próximo estreno', tipo: 'estreno' }],
  announcements: [{ external_id: 'anilist:3', titulo: 'Próximo estreno', fuente: 'AniList' }]
});

newsService.getNews = (...args) => newsImpl(...args);

const newsController = require('../controllers/newsController');

function createRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
}

test.beforeEach(() => {
  newsImpl = async () => ({
    generatedAt: '2026-01-01T00:00:00.000Z',
    airing: [{ external_id: 'anilist:1', titulo: 'En emisión' }],
    upcomingSeasons: [{ external_id: 'anilist:2', titulo: 'Próxima temporada', tipo: 'temporada' }],
    upcomingPremieres: [{ external_id: 'anilist:3', titulo: 'Próximo estreno', tipo: 'estreno' }],
    announcements: [{ external_id: 'anilist:3', titulo: 'Próximo estreno', fuente: 'AniList' }]
  });
});

test('getNews devuelve el feed con sus cuatro secciones', async () => {
  const res = createRes();
  await newsController.getNews({ user: { id: 1 } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.airing.length, 1);
  assert.equal(res.body.upcomingSeasons.length, 1);
  assert.equal(res.body.upcomingPremieres.length, 1);
  assert.equal(res.body.announcements.length, 1);
  assert.equal(res.body.announcements[0].fuente, 'AniList');
});

test('getNews degrada a listas vacías si el servicio falla', async () => {
  newsImpl = async () => {
    throw new Error('API caída');
  };

  const res = createRes();
  await newsController.getNews({ user: { id: 1 } }, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.airing, []);
  assert.deepEqual(res.body.upcomingSeasons, []);
  assert.deepEqual(res.body.upcomingPremieres, []);
  assert.deepEqual(res.body.announcements, []);
  assert.ok(res.body.generatedAt);
});
