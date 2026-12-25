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

function accessRow(overrides = {}) {
  return { id: 5, owner_id: 2, role: 'member', ...overrides };
}

test('getClubPosts devuelve 403 si el usuario no es miembro', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('FROM clubs c') && sql.includes('LEFT JOIN club_members')) {
      return [[accessRow({ role: null })]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.getClubPosts({ user: { id: 1 }, params: { id: '5' } }, res);
    assert.equal(res.statusCode, 403);
    assert.match(res.body.error, /unirte al club/);
  } finally {
    restoreDb();
  }
});

test('getClubPosts lista publicaciones y marca cuáles puede eliminar el usuario', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('FROM clubs c') && sql.includes('LEFT JOIN club_members')) {
      return [[accessRow()]];
    }
    if (sql.includes('FROM club_posts p')) {
      return [[
        { id: 9, club_id: 5, user_id: 1, content: 'Mía', created_at: '2026-12-25T10:00:00.000Z', username: 'ana', avatar_url: null },
        { id: 8, club_id: 5, user_id: 3, content: 'De otro', created_at: '2026-12-25T09:00:00.000Z', username: 'caro', avatar_url: null }
      ]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.getClubPosts({ user: { id: 1 }, params: { id: '5' } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.posts.length, 2);
    assert.equal(res.body.posts[0].can_delete, true);
    assert.equal(res.body.posts[1].can_delete, false);
  } finally {
    restoreDb();
  }
});

test('createClubPost valida contenido vacío o demasiado largo antes de consultar la DB', async () => {
  const restoreDb = mockQuery(async () => {
    throw new Error('No debería consultar la DB');
  });

  try {
    let res = createRes();
    await socialController.createClubPost(
      { user: { id: 1 }, params: { id: '5' }, body: { content: '   ' } },
      res
    );
    assert.equal(res.statusCode, 400);

    res = createRes();
    await socialController.createClubPost(
      { user: { id: 1 }, params: { id: '5' }, body: { content: 'x'.repeat(1001) } },
      res
    );
    assert.equal(res.statusCode, 400);
    assert.match(res.body.error, /1000 caracteres/);
  } finally {
    restoreDb();
  }
});

test('createClubPost inserta la publicación de un miembro y la devuelve', async () => {
  let inserted;
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.includes('FROM clubs c') && sql.includes('LEFT JOIN club_members')) {
      return [[accessRow()]];
    }
    if (sql.startsWith('INSERT INTO club_posts')) {
      inserted = params;
      return [{ insertId: 9 }];
    }
    if (sql.includes('FROM club_posts p')) {
      return [[{
        id: 9, club_id: 5, user_id: 1, content: 'Hola club',
        created_at: '2026-12-25T10:00:00.000Z', username: 'ana', avatar_url: 'https://img/a.png'
      }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.createClubPost(
      { user: { id: 1 }, params: { id: '5' }, body: { content: '  Hola club  ' } },
      res
    );
    assert.equal(res.statusCode, 201);
    assert.deepEqual(inserted, [5, 1, 'Hola club']);
    assert.equal(res.body.id, 9);
    assert.equal(res.body.content, 'Hola club');
    assert.equal(res.body.can_delete, true);
  } finally {
    restoreDb();
  }
});

test('getClubMessages devuelve los mensajes en orden cronológico', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('FROM clubs c') && sql.includes('LEFT JOIN club_members')) {
      return [[accessRow()]];
    }
    if (sql.includes('FROM club_messages m')) {
      return [[
        { id: 3, club_id: 5, user_id: 3, content: 'Segundo', created_at: '2026-12-25T10:01:00.000Z', username: 'caro', avatar_url: null },
        { id: 2, club_id: 5, user_id: 1, content: 'Primero', created_at: '2026-12-25T10:00:00.000Z', username: 'ana', avatar_url: null }
      ]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.getClubMessages({ user: { id: 1 }, params: { id: '5' } }, res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.messages.map((m) => m.id), [2, 3]);
    assert.equal(res.body.messages[0].can_delete, true);
    assert.equal(res.body.messages[1].can_delete, false);
  } finally {
    restoreDb();
  }
});

test('createClubMessage valida longitud e inserta el mensaje del miembro', async () => {
  let inserted;
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.includes('FROM clubs c') && sql.includes('LEFT JOIN club_members')) {
      return [[accessRow()]];
    }
    if (sql.startsWith('INSERT INTO club_messages')) {
      inserted = params;
      return [{ insertId: 14 }];
    }
    if (sql.includes('FROM club_messages m')) {
      return [[{
        id: 14, club_id: 5, user_id: 1, content: 'Buenísimo',
        created_at: '2026-12-25T10:02:00.000Z', username: 'ana', avatar_url: null
      }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    let res = createRes();
    await socialController.createClubMessage(
      { user: { id: 1 }, params: { id: '5' }, body: { content: 'x'.repeat(501) } },
      res
    );
    assert.equal(res.statusCode, 400);
    assert.match(res.body.error, /500 caracteres/);

    res = createRes();
    await socialController.createClubMessage(
      { user: { id: 1 }, params: { id: '5' }, body: { content: ' Buenísimo ' } },
      res
    );
    assert.equal(res.statusCode, 201);
    assert.deepEqual(inserted, [5, 1, 'Buenísimo']);
    assert.equal(res.body.id, 14);
    assert.equal(res.body.can_delete, true);
  } finally {
    restoreDb();
  }
});

test('deleteClubPost permite al dueño eliminar publicaciones de otros', async () => {
  let deleted;
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.includes('FROM clubs c') && sql.includes('LEFT JOIN club_members')) {
      return [[accessRow({ owner_id: 1, role: 'owner' })]];
    }
    if (sql.startsWith('SELECT id, user_id FROM club_posts')) {
      return [[{ id: 9, user_id: 3 }]];
    }
    if (sql.startsWith('DELETE FROM club_posts')) {
      deleted = params;
      return [{}];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.deleteClubPost(
      { user: { id: 1 }, params: { id: '5', postId: '9' } },
      res
    );
    assert.equal(res.statusCode, 200);
    assert.deepEqual(deleted, [9, 5]);
  } finally {
    restoreDb();
  }
});

test('deleteClubPost impide que un miembro común elimine publicaciones ajenas', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('FROM clubs c') && sql.includes('LEFT JOIN club_members')) {
      return [[accessRow()]];
    }
    if (sql.startsWith('SELECT id, user_id FROM club_posts')) {
      return [[{ id: 9, user_id: 3 }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.deleteClubPost(
      { user: { id: 1 }, params: { id: '5', postId: '9' } },
      res
    );
    assert.equal(res.statusCode, 403);
    assert.match(res.body.error, /Solo el autor o el dueño/);
  } finally {
    restoreDb();
  }
});

test('deleteClubMessage permite al autor eliminar su mensaje', async () => {
  let deleted;
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.includes('FROM clubs c') && sql.includes('LEFT JOIN club_members')) {
      return [[accessRow()]];
    }
    if (sql.startsWith('SELECT id, user_id FROM club_messages')) {
      return [[{ id: 14, user_id: 1 }]];
    }
    if (sql.startsWith('DELETE FROM club_messages')) {
      deleted = params;
      return [{}];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.deleteClubMessage(
      { user: { id: 1 }, params: { id: '5', messageId: '14' } },
      res
    );
    assert.equal(res.statusCode, 200);
    assert.deepEqual(deleted, [14, 5]);
  } finally {
    restoreDb();
  }
});

test('getClub no expone la lista de miembros a quien no pertenece al club', async () => {
  let membersQueried = false;
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('EXISTS(SELECT 1 FROM club_members cme')) {
      return [[{ id: 5, name: 'Shonen', owner_id: 2, member_count: 3, joined: 0 }]];
    }
    if (sql.includes('FROM club_members cm')) {
      membersQueried = true;
      return [[]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.getClub({ user: { id: 1 }, params: { id: '5' } }, res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.members, []);
    assert.equal(res.body.membersRestricted, true);
    assert.equal(membersQueried, false);
  } finally {
    restoreDb();
  }
});

test('getClub expone la lista de miembros a un integrante del club', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('EXISTS(SELECT 1 FROM club_members cme')) {
      return [[{ id: 5, name: 'Shonen', owner_id: 2, member_count: 2, joined: 1 }]];
    }
    if (sql.includes('FROM club_members cm')) {
      return [[
        { user_id: 2, username: 'dueño', role: 'owner', joined_at: '2026-01-01T00:00:00.000Z' },
        { user_id: 1, username: 'yo', role: 'member', joined_at: '2026-01-02T00:00:00.000Z' }
      ]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.getClub({ user: { id: 1 }, params: { id: '5' } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.members.length, 2);
    assert.equal(res.body.membersRestricted, undefined);
  } finally {
    restoreDb();
  }
});
