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
