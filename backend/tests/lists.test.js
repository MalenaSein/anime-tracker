const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../config/database');
const listController = require('../controllers/listController');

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
  return () => { db.query = original; };
}

const HEADER_SQL = 'SELECT l.id, l.nombre, l.created_at, l.updated_at';
const ITEMS_SQL = 'JOIN animes a ON a.id = li.anime_id';

test('createList crea la lista y devuelve detalles', async () => {
  let insertParams;
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.includes('COUNT(*) AS total FROM anime_lists')) return [[{ total: 0 }]];
    if (sql.startsWith('INSERT INTO anime_lists')) {
      insertParams = params;
      return [{ insertId: 7 }];
    }
    if (sql.includes(HEADER_SQL)) return [[{ id: 7, nombre: 'Favoritos', item_count: 0 }]];
    if (sql.includes(ITEMS_SQL)) return [[]];
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await listController.createList({ user: { id: 1 }, body: { nombre: '  Favoritos  ' } }, res);
    assert.equal(res.statusCode, 201);
    assert.deepEqual(insertParams, [1, 'Favoritos']);
    assert.equal(res.body.id, 7);
    assert.deepEqual(res.body.animes, []);
  } finally {
    restoreDb();
  }
});

test('createList rechaza nombre vacío o demasiado largo', async () => {
  const restoreDb = mockQuery(async () => { throw new Error('no debería consultar'); });
  try {
    const empty = createRes();
    await listController.createList({ user: { id: 1 }, body: { nombre: '   ' } }, empty);
    assert.equal(empty.statusCode, 400);

    const long = createRes();
    await listController.createList({ user: { id: 1 }, body: { nombre: 'a'.repeat(61) } }, long);
    assert.equal(long.statusCode, 400);
  } finally {
    restoreDb();
  }
});

test('createList devuelve 409 con nombre duplicado', async () => {
  const duplicateError = new Error('dup');
  duplicateError.code = 'ER_DUP_ENTRY';
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('COUNT(*) AS total FROM anime_lists')) return [[{ total: 1 }]];
    if (sql.startsWith('INSERT INTO anime_lists')) throw duplicateError;
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await listController.createList({ user: { id: 1 }, body: { nombre: 'Favoritos' } }, res);
    assert.equal(res.statusCode, 409);
    assert.match(res.body.error, /Ya tenés una lista/);
  } finally {
    restoreDb();
  }
});

test('createList devuelve 409 al superar el máximo de listas', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('COUNT(*) AS total FROM anime_lists')) return [[{ total: 50 }]];
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await listController.createList({ user: { id: 1 }, body: { nombre: 'Nueva' } }, res);
    assert.equal(res.statusCode, 409);
    assert.match(res.body.error, /máximo de 50 listas/);
  } finally {
    restoreDb();
  }
});

test('addItem rechaza animes que no pertenecen al usuario', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes(HEADER_SQL)) return [[{ id: 7, nombre: 'Favoritos', item_count: 0 }]];
    if (sql.includes('SELECT id FROM animes WHERE id = ? AND user_id = ?')) return [[]];
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await listController.addItem({ user: { id: 1 }, params: { id: '7' }, body: { anime_id: 99 } }, res);
    assert.equal(res.statusCode, 404);
  } finally {
    restoreDb();
  }
});

test('addItem es idempotente si el anime ya está en la lista', async () => {
  const duplicateError = new Error('dup');
  duplicateError.code = 'ER_DUP_ENTRY';
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes(HEADER_SQL)) return [[{ id: 7, nombre: 'Favoritos', item_count: 1 }]];
    if (sql.includes('SELECT id FROM animes WHERE id = ? AND user_id = ?')) return [[{ id: 9 }]];
    if (sql.includes('COUNT(*) AS total FROM anime_list_items')) return [[{ total: 1 }]];
    if (sql.startsWith('INSERT INTO anime_list_items')) throw duplicateError;
    if (sql.includes(ITEMS_SQL)) return [[{ id: 9, nombre: 'Bleach' }]];
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await listController.addItem({ user: { id: 1 }, params: { id: '7' }, body: { anime_id: 9 } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.animes.length, 1);
  } finally {
    restoreDb();
  }
});

test('getList devuelve 404 si la lista no es del usuario', async () => {
  const restoreDb = mockQuery(async () => [[]]);
  try {
    const res = createRes();
    await listController.getList({ user: { id: 1 }, params: { id: '7' } }, res);
    assert.equal(res.statusCode, 404);
  } finally {
    restoreDb();
  }
});

test('deleteList devuelve 404 si no existe', async () => {
  const restoreDb = mockQuery(async () => [{ affectedRows: 0 }]);
  try {
    const res = createRes();
    await listController.deleteList({ user: { id: 1 }, params: { id: '7' } }, res);
    assert.equal(res.statusCode, 404);
  } finally {
    restoreDb();
  }
});

test('removeItem devuelve la lista actualizada', async () => {
  let deleteParams;
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.includes(HEADER_SQL)) return [[{ id: 7, nombre: 'Favoritos', item_count: 0 }]];
    if (sql.startsWith('DELETE FROM anime_list_items')) {
      deleteParams = params;
      return [{ affectedRows: 1 }];
    }
    if (sql.includes(ITEMS_SQL)) return [[]];
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await listController.removeItem({ user: { id: 1 }, params: { id: '7', animeId: '9' } }, res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(deleteParams, [7, 9]);
    assert.deepEqual(res.body.animes, []);
  } finally {
    restoreDb();
  }
});

test('getLists devuelve las listas con su conteo', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('FROM anime_lists l')) return [[{ id: 1, nombre: 'Favoritos', item_count: 3 }]];
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await listController.getLists({ user: { id: 1 } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body[0].item_count, 3);
  } finally {
    restoreDb();
  }
});
