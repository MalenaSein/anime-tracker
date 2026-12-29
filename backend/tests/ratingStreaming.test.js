const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../config/database');
const ratingController = require('../controllers/ratingController');
const streamingController = require('../controllers/streamingController');
const { buildNotificationLinks, getAppBaseUrl } = require('../utils/notificationLinks');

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

test('setRating valida la escala 1-5 antes de consultar la DB', async () => {
  const restoreDb = mockQuery(async () => {
    throw new Error('No debería consultar la DB');
  });

  try {
    for (const calificacion of [0, 6, 2.5, '']) {
      const res = createRes();
      await ratingController.setRating(
        {
          user: { id: 1 },
          params: { id: '3' },
          body: { temporada: 1, episodio: 0, calificacion }
        },
        res
      );
      assert.equal(res.statusCode, 400);
    }
  } finally {
    restoreDb();
  }
});

test('setRating guarda temporada/episodio y devuelve el resumen agrupado', async () => {
  let insertedParams;
  let streakTouched = false;
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.includes('SELECT id FROM animes WHERE id = ? AND user_id = ?')) {
      return [[{ id: 3 }]];
    }
    if (sql.startsWith('INSERT INTO anime_ratings')) {
      insertedParams = params;
      return [{}];
    }
    if (sql.startsWith('INSERT IGNORE INTO user_stats')) return [{}];
    if (sql.includes('SELECT current_streak, longest_streak, last_activity_date')) {
      return [[{ current_streak: 0, longest_streak: 0, last_activity_date: null }]];
    }
    if (sql.includes('SET current_streak = ?')) {
      streakTouched = true;
      return [{}];
    }
    if (sql.includes('FROM anime_ratings')) {
      return [[
        { temporada: 1, episodio: 0, calificacion: 5, updated_at: '2026-01-01' },
        { temporada: 1, episodio: 2, calificacion: 4, updated_at: '2026-01-01' }
      ]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await ratingController.setRating(
      {
        user: { id: 2 },
        params: { id: '3' },
        body: { temporada: 1, episodio: 2, calificacion: 4 }
      },
      res
    );

    assert.equal(res.statusCode, 200);
    assert.deepEqual(insertedParams, [2, 3, 1, 2, 4]);
    assert.equal(streakTouched, true);
    assert.equal(res.body.ratings.length, 1);
    assert.equal(res.body.ratings[0].calificacion, 5);
    assert.equal(res.body.ratings[0].episodes.length, 1);
    assert.equal(res.body.ratings[0].episodes[0].episodio, 2);
  } finally {
    restoreDb();
  }
});

test('setRating devuelve 404 si el anime no pertenece al usuario', async () => {
  const restoreDb = mockQuery(async () => [[]]);

  try {
    const res = createRes();
    await ratingController.setRating(
      {
        user: { id: 2 },
        params: { id: '99' },
        body: { temporada: 1, calificacion: 3 }
      },
      res
    );
    assert.equal(res.statusCode, 404);
  } finally {
    restoreDb();
  }
});

test('deleteRating elimina la calificación indicada', async () => {
  let deleteParams;
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.includes('SELECT id FROM animes WHERE id = ? AND user_id = ?')) {
      return [[{ id: 3 }]];
    }
    if (sql.startsWith('DELETE FROM anime_ratings')) {
      deleteParams = params;
      return [{}];
    }
    if (sql.includes('FROM anime_ratings')) {
      return [[]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await ratingController.deleteRating(
      { user: { id: 2 }, params: { id: '3' }, query: { temporada: '2', episodio: '5' } },
      res
    );

    assert.equal(res.statusCode, 200);
    assert.deepEqual(deleteParams, [2, 3, 2, 5]);
    assert.deepEqual(res.body.ratings, []);
  } finally {
    restoreDb();
  }
});

test('getServices devuelve solo servicios activos', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('FROM streaming_services')) {
      return [[{ id: 1, slug: 'netflix', nombre: 'Netflix', url_home: 'https://www.netflix.com' }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await streamingController.getServices({}, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body[0].nombre, 'Netflix');
  } finally {
    restoreDb();
  }
});

test('setStreaming valida URLs https y servicio', async () => {
  const restoreDb = mockQuery(async () => {
    throw new Error('No debería consultar la DB');
  });

  try {
    for (const url of ['http://netflix.com/abc', 'javascript:alert(1)', 'https://']) {
      const res = createRes();
      await streamingController.setStreaming(
        { user: { id: 1 }, params: { id: '4' }, body: { service_id: 1, url } },
        res
      );
      assert.equal(res.statusCode, 400);
    }

    const resNoService = createRes();
    await streamingController.setStreaming(
      { user: { id: 1 }, params: { id: '4' }, body: { service_id: 0, url: 'https://netflix.com/abc' } },
      resNoService
    );
    assert.equal(resNoService.statusCode, 400);
  } finally {
    restoreDb();
  }
});

test('setStreaming guarda la fuente preferida del anime', async () => {
  let upsertParams;
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.includes('SELECT id FROM animes WHERE id = ? AND user_id = ?')) return [[{ id: 4 }]];
    if (sql.includes('SELECT id FROM streaming_services')) return [[{ id: 2 }]];
    if (sql.startsWith('INSERT INTO anime_streaming')) {
      upsertParams = params;
      return [{}];
    }
    if (sql.includes('FROM anime_streaming ast')) {
      return [[{
        anime_id: 4,
        service_id: 2,
        url: 'https://www.netflix.com/title/80057281',
        slug: 'netflix',
        service_nombre: 'Netflix',
        url_home: 'https://www.netflix.com'
      }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await streamingController.setStreaming(
      {
        user: { id: 1 },
        params: { id: '4' },
        body: { service_id: 2, url: 'https://www.netflix.com/title/80057281' }
      },
      res
    );

    assert.equal(res.statusCode, 200);
    assert.deepEqual(upsertParams, [4, 2, 'https://www.netflix.com/title/80057281']);
    assert.equal(res.body.service_nombre, 'Netflix');
  } finally {
    restoreDb();
  }
});

test('setStreaming permite guardar solo el servicio sin URL', async () => {
  let upsertParams;
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.includes('SELECT id FROM animes WHERE id = ? AND user_id = ?')) return [[{ id: 4 }]];
    if (sql.includes('SELECT id FROM streaming_services')) return [[{ id: 2 }]];
    if (sql.startsWith('INSERT INTO anime_streaming')) {
      upsertParams = params;
      return [{}];
    }
    if (sql.includes('FROM anime_streaming ast')) {
      return [[{
        anime_id: 4,
        service_id: 2,
        url: '',
        slug: 'netflix',
        service_nombre: 'Netflix',
        url_home: 'https://www.netflix.com'
      }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await streamingController.setStreaming(
      {
        user: { id: 1 },
        params: { id: '4' },
        body: { service_id: 2 }
      },
      res
    );

    assert.equal(res.statusCode, 200);
    assert.deepEqual(upsertParams, [4, 2, '']);
    assert.equal(res.body.service_nombre, 'Netflix');
  } finally {
    restoreDb();
  }
});

test('buildNotificationLinks usa la URL de streaming o cae al calendario de la app', () => {
  const previousAppUrl = process.env.PUBLIC_APP_URL;
  try {
    delete process.env.PUBLIC_APP_URL;
    assert.equal(getAppBaseUrl(), 'https://malenasein.github.io/anime-tracker/');

    const fallback = buildNotificationLinks('http://insegura.example/anime');
    assert.equal(fallback.targetUrl, '?view=calendar');
    assert.equal(fallback.fallbackUrl, 'https://malenasein.github.io/anime-tracker/?view=calendar');

    const valid = buildNotificationLinks('https://www.crunchyroll.com/watch/123');
    assert.equal(valid.targetUrl, 'https://www.crunchyroll.com/watch/123');
    assert.equal(valid.fallbackUrl, 'https://malenasein.github.io/anime-tracker/?view=calendar');

    const home = buildNotificationLinks('https://www.crunchyroll.com');
    assert.equal(home.targetUrl, 'https://www.crunchyroll.com');

    process.env.PUBLIC_APP_URL = 'https://example.com/app';
    assert.equal(
      buildNotificationLinks(null).fallbackUrl,
      'https://example.com/app/?view=calendar'
    );
  } finally {
    if (previousAppUrl === undefined) delete process.env.PUBLIC_APP_URL;
    else process.env.PUBLIC_APP_URL = previousAppUrl;
  }
});
