const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../config/database');
const imageService = require('../services/imageService');

const searchCalls = [];
imageService.buscarAnimes = async (term, limit) => {
  searchCalls.push({ term, limit });
  return [
    { external_id: 'anilist:1', titulo: 'Naruto', generos: 'Action, Adventure', puntuacion: 8.5 },
    { external_id: 'anilist:2', titulo: 'Bleach', generos: 'Action', puntuacion: 7.9 }
  ];
};

const animeController = require('../controllers/animeController');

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

function mockQuery(handler) {
  const original = db.query;
  db.query = handler;
  return () => {
    db.query = original;
  };
}

test.beforeEach(() => {
  searchCalls.length = 0;
});

test('searchAnimes devuelve resultados y marca los que ya están en la lista', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('LOWER(TRIM(nombre))')) {
      return [[{ nombre: 'naruto' }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await animeController.searchAnimes(
      { user: { id: 1 }, query: { q: '  Nar  ' } },
      res
    );

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.query, 'Nar');
    assert.equal(res.body.results.length, 2);
    assert.deepEqual(searchCalls, [{ term: 'Nar', limit: 12 }]);

    const naruto = res.body.results.find((item) => item.titulo === 'Naruto');
    const bleach = res.body.results.find((item) => item.titulo === 'Bleach');
    assert.equal(naruto.en_lista, true);
    assert.equal(bleach.en_lista, false);
  } finally {
    restoreDb();
  }
});

test('searchAnimes rechaza un término vacío sin llamar al servicio externo', async () => {
  const res = createRes();
  await animeController.searchAnimes(
    { user: { id: 1 }, query: { q: '   ' } },
    res
  );

  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /término de búsqueda/);
  assert.equal(searchCalls.length, 0);
});

test('searchAnimes rechaza un término demasiado largo', async () => {
  const res = createRes();
  await animeController.searchAnimes(
    { user: { id: 1 }, query: { q: 'x'.repeat(101) } },
    res
  );

  assert.equal(res.statusCode, 400);
  assert.equal(searchCalls.length, 0);
});
