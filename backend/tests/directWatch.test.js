const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../config/database');
const socialController = require('../controllers/socialController');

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

// Responde a las consultas de notificación/push que dispara notifySafely
// para que no rompan el flujo principal.
function notificationFallback(sql) {
  if (sql.includes('FROM notification_settings')) return [[{ enabled: 1 }]];
  if (sql.startsWith('INSERT INTO notifications')) return [{ insertId: 99 }];
  if (sql.includes('FROM push_subscriptions')) return [[]];
  return null;
}

const PARTY_ROW = {
  id: 3,
  host_id: 1,
  guest_id: 2,
  anime_id: 5,
  episode: 1,
  position: 0,
  status: 'active',
  created_at: '2026-12-25 10:00:00',
  updated_at: '2026-12-25 10:00:00',
  anime_nombre: 'Naruto',
  anime_imagen: null,
  host_username: 'ana',
  guest_username: 'beto',
  host_avatar: null,
  guest_avatar: null
};

test('createDirectMessage rechaza chatear con quien no es amigo', async () => {
  let inserted = false;
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('FROM friendships')) return [[]];
    if (sql.startsWith('INSERT INTO direct_messages')) {
      inserted = true;
      return [{ insertId: 1 }];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.createDirectMessage(
      { user: { id: 1 }, params: { friendId: '2' }, body: { content: 'Hola' } },
      res
    );
    assert.equal(res.statusCode, 403);
    assert.equal(inserted, false);
  } finally {
    restoreDb();
  }
});

test('createDirectMessage guarda y notifica cuando son amigos', async () => {
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.includes('FROM friendships')) return [[{ id: 1 }]];
    if (sql.startsWith('INSERT INTO direct_messages')) {
      assert.deepEqual(params, [1, 2, 'Hola beto']);
      return [{ insertId: 10 }];
    }
    if (sql.includes('FROM direct_messages WHERE id = ?')) {
      return [[{ id: 10, sender_id: 1, recipient_id: 2, content: 'Hola beto', read_at: null, created_at: '2026-12-25 10:00:00' }]];
    }
    const fallback = notificationFallback(sql);
    if (fallback) return fallback;
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.createDirectMessage(
      { user: { id: 1, username: 'ana' }, params: { friendId: '2' }, body: { content: '  Hola beto  ' } },
      res
    );
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.mine, true);
    assert.equal(res.body.content, 'Hola beto');
  } finally {
    restoreDb();
  }
});

test('getDirectMessages marca los mensajes y devuelve cursor', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('FROM friendships')) return [[{ id: 1 }]];
    if (sql.includes('FROM direct_messages') && sql.includes('ORDER BY id DESC')) {
      return [[
        { id: 5, sender_id: 2, recipient_id: 1, content: 'b', read_at: null, created_at: '2026-12-25 10:05:00' },
        { id: 4, sender_id: 1, recipient_id: 2, content: 'a', read_at: null, created_at: '2026-12-25 10:04:00' },
        { id: 3, sender_id: 2, recipient_id: 1, content: 'z', read_at: null, created_at: '2026-12-25 10:03:00' }
      ]];
    }
    if (sql.startsWith('UPDATE direct_messages')) return [{}];
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.getDirectMessages(
      { user: { id: 1 }, params: { friendId: '2' }, query: { limit: '2' } },
      res
    );
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.messages.length, 2);
    assert.equal(res.body.messages[0].id, 4);
    assert.equal(res.body.messages[1].id, 5);
    assert.equal(res.body.messages[0].mine, true);
    assert.equal(res.body.messages[1].mine, false);
    assert.equal(res.body.hasMore, true);
    assert.equal(res.body.nextCursor, 4);
  } finally {
    restoreDb();
  }
});

test('createWatchParty exige amistad y crea la sesión', async () => {
  let insertParams;
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.includes('FROM friendships')) return [[{ id: 1 }]];
    if (sql.includes('SELECT id, nombre FROM animes')) return [[{ id: 5, nombre: 'Naruto' }]];
    if (sql.includes('FROM watch_parties') && sql.includes("status = 'active'")) return [[]];
    if (sql.startsWith('INSERT INTO watch_parties')) {
      insertParams = params;
      return [{ insertId: 3 }];
    }
    if (sql.includes('FROM watch_parties wp')) return [[PARTY_ROW]];
    const fallback = notificationFallback(sql);
    if (fallback) return fallback;
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.createWatchParty(
      { user: { id: 1, username: 'ana' }, body: { friend_id: 2, anime_id: 5 } },
      res
    );
    assert.equal(res.statusCode, 201);
    assert.deepEqual(insertParams, [1, 2, 5]);
    assert.equal(res.body.anime.nombre, 'Naruto');
    assert.equal(res.body.is_host, true);
  } finally {
    restoreDb();
  }
});

test('updateWatchParty actualiza el episodio y valida el rango', async () => {
  let updateParams;
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.includes('FROM watch_parties wp')) return [[PARTY_ROW]];
    if (sql.startsWith('UPDATE watch_parties')) {
      updateParams = params;
      return [{}];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const invalid = createRes();
    await socialController.updateWatchParty(
      { user: { id: 1 }, params: { id: '3' }, body: { episode: 0 } },
      invalid
    );
    assert.equal(invalid.statusCode, 400);

    const res = createRes();
    await socialController.updateWatchParty(
      { user: { id: 1 }, params: { id: '3' }, body: { episode: 2 } },
      res
    );
    assert.equal(res.statusCode, 200);
    assert.deepEqual(updateParams, [2, 3]);
  } finally {
    restoreDb();
  }
});

test('getWatchParty rechaza a quien no participa de la sesión', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('FROM watch_parties wp')) return [[PARTY_ROW]];
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.getWatchParty({ user: { id: 99 }, params: { id: '3' } }, res);
    assert.equal(res.statusCode, 403);
  } finally {
    restoreDb();
  }
});
