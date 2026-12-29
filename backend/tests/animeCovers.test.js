const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../config/database');
const imageService = require('../services/imageService');

const externalCalls = [];
imageService.obtenerDatosAnime = async (nombre) => {
  externalCalls.push(nombre);
  if (nombre.startsWith('Externa')) {
    return {
      imagen_url: `https://external.test/${encodeURIComponent(nombre)}.jpg`,
      generos: 'Action, Drama'
    };
  }
  return null;
};
imageService.obtenerImagenPorDefecto = () => 'https://placehold.co/300x450?text=Sin+Portada';

const animeController = require('../controllers/animeController');

const BUNDLED_NAME = '1/2 ranma';
const BUNDLED_COVER = 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx210-qgahLDYT0t9b.png';
const PLACEHOLDER = 'https://placehold.co/300x450?text=Sin+Portada';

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
  externalCalls.length = 0;
});

test('createAnime usa la portada incluida', async () => {
  let insertParams;
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.includes('LOWER(TRIM(nombre))')) {
      return [[]];
    }
    if (sql.startsWith('INSERT INTO animes')) {
      insertParams = params;
      return [{ insertId: 10 }];
    }
    if (sql.includes('SELECT * FROM animes WHERE id = ?')) {
      return [[{ id: 10, usuario_id: 1, nombre: BUNDLED_NAME, imagen_url: BUNDLED_COVER }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await animeController.createAnime(
      { user: { id: 1 }, body: { nombre: BUNDLED_NAME } },
      res
    );

    assert.equal(res.statusCode, 201);
    assert.equal(insertParams[2], BUNDLED_COVER);
    // Orden de columnas: (user_id, nombre, imagen_url, tipo, capitulos, estado,
    // calificacion, generos, nota). Sin rating => calificacion null.
    assert.equal(insertParams[6], null);
  } finally {
    restoreDb();
  }
});

test('createAnime guarda la calificación enviada', async () => {
  let insertParams;
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.includes('LOWER(TRIM(nombre))')) {
      return [[]];
    }
    if (sql.startsWith('INSERT INTO animes')) {
      insertParams = params;
      return [{ insertId: 12 }];
    }
    if (sql.includes('SELECT * FROM animes WHERE id = ?')) {
      return [[{ id: 12, nombre: 'Con Rating', calificacion: 4 }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await animeController.createAnime(
      { user: { id: 1 }, body: { nombre: 'Con Rating', calificacion: 4 } },
      res
    );

    assert.equal(res.statusCode, 201);
    assert.equal(insertParams[6], 4);
  } finally {
    restoreDb();
  }
});

test('createAnime rechaza una calificación fuera de rango', async () => {
  let inserted = false;
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('LOWER(TRIM(nombre))')) {
      return [[]];
    }
    if (sql.startsWith('INSERT INTO animes')) {
      inserted = true;
      return [{ insertId: 13 }];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await animeController.createAnime(
      { user: { id: 1 }, body: { nombre: 'Rating Invalido', calificacion: 9 } },
      res
    );

    assert.equal(res.statusCode, 400);
    assert.match(res.body.error, /calificación/);
    assert.equal(inserted, false);
  } finally {
    restoreDb();
  }
});

test('createAnime busca portada externa y usa placeholder si falla', async () => {
  const covers = [];
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.includes('LOWER(TRIM(nombre))')) {
      return [[]];
    }
    if (sql.startsWith('INSERT INTO animes')) {
      covers.push(params[2]);
      return [{ insertId: covers.length }];
    }
    if (sql.includes('SELECT * FROM animes WHERE id = ?')) {
      return [[{ id: covers.length, nombre: params[0], imagen_url: covers[covers.length - 1] }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const resOk = createRes();
    await animeController.createAnime(
      { user: { id: 1 }, body: { nombre: 'Externa Test' } },
      resOk
    );
    assert.equal(resOk.statusCode, 201);
    assert.equal(covers[0], 'https://external.test/Externa%20Test.jpg');

    const resFallback = createRes();
    await animeController.createAnime(
      { user: { id: 1 }, body: { nombre: 'SinPortada Test' } },
      resFallback
    );
    assert.equal(resFallback.statusCode, 201);
    assert.equal(covers[1], PLACEHOLDER);
    assert.deepEqual(externalCalls.slice(-2), ['Externa Test', 'SinPortada Test']);
  } finally {
    restoreDb();
  }
});

test('updateAnime actualiza la portada al cambiar el nombre', async () => {
  let updateParams;
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.includes('SELECT * FROM animes WHERE id = ? AND user_id = ?')) {
      return [[{
        id: 7,
        nombre: 'Nombre Viejo',
        tipo: 'TV',
        capitulos_vistos: 2,
        estado: 'viendo',
        calificacion: 4,
        imagen_url: 'https://cdn.test/vieja.jpg'
      }]];
    }
    if (sql.includes('LOWER(TRIM(nombre))')) {
      return [[]];
    }
    if (sql.startsWith('UPDATE animes')) {
      updateParams = params;
      return [{ affectedRows: 1 }];
    }
    if (sql.includes('SELECT * FROM animes WHERE id = ?')) {
      return [[{ id: 7, nombre: params[0], imagen_url: updateParams[5] }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await animeController.updateAnime(
      { user: { id: 1 }, params: { id: '7' }, body: { nombre: 'Externa Nueva' } },
      res
    );

    assert.equal(res.statusCode, 200);
    assert.equal(updateParams[5], 'https://external.test/Externa%20Nueva.jpg');
    assert.deepEqual(externalCalls, ['Externa Nueva']);
  } finally {
    restoreDb();
  }
});

test('updateAnime conserva la portada si no cambia el nombre', async () => {
  let updateParams;
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.includes('SELECT * FROM animes WHERE id = ? AND user_id = ?')) {
      return [[{
        id: 8,
        nombre: 'Mismo Nombre',
        tipo: 'TV',
        capitulos_vistos: 2,
        estado: 'viendo',
        calificacion: 4,
        imagen_url: 'https://cdn.test/ok.jpg'
      }]];
    }
    if (sql.startsWith('UPDATE animes')) {
      updateParams = params;
      return [{ affectedRows: 1 }];
    }
    if (sql.includes('SELECT * FROM animes WHERE id = ?')) {
      return [[{ id: 8, nombre: 'Mismo Nombre', imagen_url: updateParams[5] }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await animeController.updateAnime(
      { user: { id: 1 }, params: { id: '8' }, body: { capitulos_vistos: 3 } },
      res
    );

    assert.equal(res.statusCode, 200);
    assert.equal(updateParams[5], 'https://cdn.test/ok.jpg');
    assert.equal(externalCalls.length, 0);
  } finally {
    restoreDb();
  }
});


test('updateAnime registra actividad diaria al cambiar capítulos aunque no otorgue XP', async () => {
  let streakParams;
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.includes('SELECT * FROM animes WHERE id = ? AND user_id = ?')) {
      return [[{
        id: 9,
        nombre: 'One Piece',
        tipo: 'TV',
        capitulos_vistos: 2,
        estado: 'viendo',
        calificacion: 4,
        imagen_url: 'https://cdn.test/ok.jpg'
      }]];
    }
    if (sql.startsWith('UPDATE animes')) return [{ affectedRows: 1 }];
    if (sql.includes('SELECT * FROM animes WHERE id = ?')) {
      return [[{ id: 9, nombre: 'One Piece', capitulos_vistos: 3 }]];
    }
    if (sql.startsWith('INSERT IGNORE INTO user_stats')) return [{}];
    if (sql.includes('SELECT current_streak, longest_streak, last_activity_date')) {
      return [[{ current_streak: 0, longest_streak: 0, last_activity_date: null }]];
    }
    if (sql.includes('SET current_streak = ?')) {
      streakParams = params;
      return [{}];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await animeController.updateAnime(
      { user: { id: 1 }, params: { id: '9' }, body: { capitulos_vistos: 3 } },
      res
    );
    assert.equal(res.statusCode, 200);
    assert.equal(streakParams?.[0], 1);
    assert.equal(streakParams?.[1], 1);
    assert.match(streakParams?.[2] || '', /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(streakParams?.[3], 1);
  } finally {
    restoreDb();
  }
});

test('createAnime rechaza un anime duplicado del mismo usuario', async () => {
  let inserted = false;
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('LOWER(TRIM(nombre))')) {
      return [[{ id: 3 }]];
    }
    if (sql.startsWith('INSERT INTO animes')) {
      inserted = true;
      return [{ insertId: 11 }];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await animeController.createAnime(
      { user: { id: 1 }, body: { nombre: '  Naruto  ' } },
      res
    );
    assert.equal(res.statusCode, 409);
    assert.match(res.body.error, /Ya tenés un anime/);
    assert.equal(inserted, false);
  } finally {
    restoreDb();
  }
});

test('refreshCovers procesa por lotes y calcula remaining', async () => {
  const rows = [1, 2, 3].map((id) => ({
    id,
    user_id: 1,
    nombre: `Externa Lote ${id}`,
    imagen_url: PLACEHOLDER,
    generos: null,
    season: null,
    season_year: null,
    metadata_attempts: 0,
    metadata_retry_at: null
  }));
  const updatedIds = [];

  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.includes('FROM animes') && sql.includes('WHERE user_id = ?')) {
      return [rows];
    }
    if (sql.startsWith('UPDATE animes SET')) {
      const id = params[params.length - 2];
      const row = rows.find((item) => item.id === id);
      row.imagen_url = `https://external.test/lote-${id}.jpg`;
      row.generos = 'Action, Drama';
      row.season = 'WINTER';
      row.season_year = 2024;
      row.metadata_attempts = 0;
      row.metadata_retry_at = null;
      updatedIds.push(id);
      return [{ affectedRows: 1 }];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const firstRes = createRes();
    await animeController.refreshCovers(
      { user: { id: 1 }, body: { limit: 2 }, query: {} },
      firstRes
    );

    assert.equal(firstRes.statusCode, 200);
    assert.equal(firstRes.body.processed, 2);
    assert.equal(firstRes.body.updated, 2);
    assert.equal(firstRes.body.remaining, 1);
    assert.deepEqual(updatedIds, [1, 2]);

    const secondRes = createRes();
    await animeController.refreshCovers(
      { user: { id: 1 }, body: { limit: 2 }, query: {} },
      secondRes
    );

    assert.equal(secondRes.body.processed, 1);
    assert.equal(secondRes.body.updated, 1);
    assert.equal(secondRes.body.remaining, 0);
    assert.deepEqual(updatedIds, [1, 2, 3]);
  } finally {
    restoreDb();
  }
});

test('refreshCovers programa un reintento futuro cuando no encuentra datos', async () => {
  const rows = [{
    id: 51,
    user_id: 1,
    nombre: 'Sin Datos Reintento',
    imagen_url: PLACEHOLDER,
    generos: null,
    season: null,
    season_year: null,
    metadata_attempts: 0,
    metadata_retry_at: null
  }];
  const retryUpdates = [];

  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.includes('FROM animes') && sql.includes('WHERE user_id = ?')) {
      return [rows];
    }
    if (sql.startsWith('UPDATE animes')) {
      retryUpdates.push({ sql, params });
      rows[0].metadata_attempts = params[0];
      rows[0].metadata_retry_at = new Date(Date.now() + params[1] * 60 * 1000);
      return [{ affectedRows: 1 }];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await animeController.refreshCovers(
      { user: { id: 1 }, body: { limit: 10 }, query: {} },
      res
    );

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.processed, 1);
    assert.equal(res.body.updated, 0);
    assert.equal(res.body.failed, 1);
    assert.equal(res.body.remaining, 0);
    assert.equal(res.body.scheduledRetries, 1);
    assert.deepEqual(res.body.notFound, ['Sin Datos Reintento']);
    assert.equal(retryUpdates.length, 1);
    assert.match(retryUpdates[0].sql, /metadata_attempts = \?/);
    assert.match(retryUpdates[0].sql, /metadata_retry_at = DATE_ADD/);
    assert.deepEqual(retryUpdates[0].params, [1, 5, 51, 1]);
    assert.ok(rows[0].metadata_retry_at instanceof Date);

    // Una consulta inmediata no vuelve a golpear la API: sigue en backoff.
    const secondRes = createRes();
    await animeController.refreshCovers(
      { user: { id: 1 }, body: { limit: 10 }, query: {} },
      secondRes
    );
    assert.equal(secondRes.body.processed, 0);
    assert.equal(secondRes.body.scheduledRetries, 1);
    assert.equal(retryUpdates.length, 1);
  } finally {
    restoreDb();
  }
});

test('el scheduler procesa animes pendientes de todos los usuarios', async () => {
  const rows = [{
    id: 61,
    user_id: 9,
    nombre: 'Externa Scheduler',
    imagen_url: PLACEHOLDER,
    generos: null,
    season: null,
    season_year: null,
    metadata_attempts: 0,
    metadata_retry_at: null
  }];

  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.includes('FROM animes') && sql.includes('metadata_retry_at <= NOW()')) {
      return [rows];
    }
    if (sql.startsWith('UPDATE animes SET')) {
      assert.match(sql, /metadata_attempts = 0/);
      assert.equal(params[params.length - 1], 9);
      rows[0].imagen_url = 'https://external.test/scheduler.jpg';
      rows[0].generos = 'Action, Drama';
      return [{ affectedRows: 1 }];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const { runMetadataEnrichment } = require('../jobs/metadataScheduler');
    const result = await runMetadataEnrichment({ limit: 10 });
    assert.equal(result.processed, 1);
    assert.equal(result.updated, 1);
    assert.equal(result.completed, 1);
    assert.equal(result.failed, 0);
    assert.equal(result.remaining, 0);
    assert.equal(rows[0].imagen_url, 'https://external.test/Externa%20Scheduler.jpg');
  } finally {
    restoreDb();
  }
});

test('calculateMetadataRetryDelay aplica backoff creciente', () => {
  const { retryDelayMinutes } = require('../services/animeMetadataService');
  assert.deepEqual(
    [1, 2, 3, 4, 5, 99].map((attempt) => retryDelayMinutes(attempt)),
    [5, 30, 120, 360, 1440, 1440]
  );
});

test('importAnimes responde sin esperar metadatos externos', async () => {
  const rows = [];
  const originalGetConnection = db.getConnection;

  const restoreDb = mockQuery(async () => [[]]);

  db.getConnection = async () => ({
    beginTransaction: async () => {},
    commit: async () => {},
    rollback: async () => {},
    release: () => {},
    query: async (sql, params) => {
      if (sql.startsWith('SELECT id, nombre FROM animes')) {
        return [[]];
      }
      if (sql.startsWith('INSERT INTO animes')) {
        const row = {
          id: rows.length + 1,
          nombre: params[1],
          imagen_url: params[2],
          generos: params[7],
          season: null,
          season_year: null
        };
        rows.push(row);
        return [{ insertId: row.id }];
      }
      throw new Error(`Query de conexión no esperada: ${sql}`);
    }
  });

  try {
    const res = createRes();
    await animeController.importAnimes(
      {
        user: { id: 1 },
        body: {
          animes: [{
            nombre: 'Externa Importada',
            tipo: 'TV',
            estado: 'completado',
            capitulos_vistos: 12
          }]
        }
      },
      res
    );

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.imported, 1);
    assert.equal(rows[0].generos, null);
    assert.equal(externalCalls.length, 0);
  } finally {
    restoreDb();
    db.getConnection = originalGetConnection;
  }
});

test('updateAnime rechaza renombrar a un anime ya existente', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('SELECT * FROM animes WHERE id = ? AND user_id = ?')) {
      return [[{
        id: 7,
        nombre: 'Naruto',
        tipo: 'TV',
        capitulos_vistos: 2,
        estado: 'viendo',
        calificacion: 4,
        imagen_url: 'https://cdn.test/vieja.jpg'
      }]];
    }
    if (sql.includes('LOWER(TRIM(nombre))')) {
      return [[{ id: 9 }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await animeController.updateAnime(
      { user: { id: 1 }, params: { id: '7' }, body: { nombre: 'Bleach' } },
      res
    );
    assert.equal(res.statusCode, 409);
    assert.match(res.body.error, /Ya tenés un anime/);
  } finally {
    restoreDb();
  }
});
