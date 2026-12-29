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

function mockConnection(handler) {
  const original = db.getConnection;
  const state = { committed: false, rolledBack: false, released: false };
  const connection = {
    beginTransaction: async () => {},
    commit: async () => { state.committed = true; },
    rollback: async () => { state.rolledBack = true; },
    release: () => { state.released = true; },
    query: handler
  };
  db.getConnection = async () => connection;
  return {
    state,
    restore: () => {
      db.getConnection = original;
    }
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
    if (sql.includes('FROM club_post_reactions')) {
      return [[
        { post_id: 9, reaction_type: 'love', count: 2, reacted: 1 },
        { post_id: 9, reaction_type: 'like', count: 3, reacted: 0 },
        { post_id: 8, reaction_type: 'fire', count: 1, reacted: 0 }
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
    assert.deepEqual(res.body.posts[0].reactions, { love: 2, like: 3 });
    assert.equal(res.body.posts[0].my_reaction, 'love');
    assert.deepEqual(res.body.posts[1].reactions, { fire: 1 });
    assert.equal(res.body.posts[1].my_reaction, null);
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
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('FROM clubs c') && sql.includes('LEFT JOIN club_members')) {
      return [[accessRow()]];
    }
    if (sql.includes('FROM club_members WHERE club_id')) return [[]];
    throw new Error(`Query no esperada: ${sql}`);
  });
  const connection = mockConnection(async (sql, params) => {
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
    if (sql.includes('FROM club_post_reactions')) return [[]];
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.createClubPost(
      { user: { id: 1 }, params: { id: '5' }, body: { content: '  Hola club  ' } },
      res
    );
    assert.equal(res.statusCode, 201);
    assert.deepEqual(inserted, [5, 1, 'Hola club', null]);
    assert.equal(res.body.id, 9);
    assert.equal(res.body.content, 'Hola club');
    assert.equal(res.body.can_delete, true);
    assert.deepEqual(res.body.reactions, {});
    assert.equal(res.body.my_reaction, null);
    assert.equal(connection.state.committed, true);
    assert.equal(connection.state.released, true);
  } finally {
    connection.restore();
    restoreDb();
  }
});

test('createClubPost guarda una imagen y permite publicar solo con imagen', async () => {
  let inserted;
  const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
  const dataUrl = `data:image/png;base64,${pngBytes.toString('base64')}`;
  const mediaInserts = [];

  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('FROM clubs c') && sql.includes('LEFT JOIN club_members')) {
      return [[accessRow()]];
    }
    if (sql.includes('FROM club_members WHERE club_id')) return [[]];
    throw new Error(`Query no esperada: ${sql}`);
  });
  const connection = mockConnection(async (sql, params) => {
    if (sql.startsWith('INSERT INTO media')) {
      mediaInserts.push(params);
      return [{ insertId: 1 }];
    }
    if (sql.startsWith('INSERT INTO club_posts')) {
      inserted = params;
      return [{ insertId: 11 }];
    }
    if (sql.includes('FROM club_posts p')) {
      return [[{
        id: 11, club_id: 5, user_id: 1, content: '',
        image_url: '/uploads/club-posts/5-abc.png',
        created_at: '2026-12-25T10:00:00.000Z', username: 'ana', avatar_url: null
      }]];
    }
    if (sql.includes('FROM club_post_reactions')) return [[]];
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.createClubPost(
      { user: { id: 1, username: 'ana' }, params: { id: '5' }, body: { content: '', image: dataUrl } },
      res
    );
    assert.equal(res.statusCode, 201);
    assert.equal(inserted[2], '');
    assert.equal(mediaInserts.length, 1);
    assert.match(inserted[3], /^\/uploads\/club-posts\/5-[a-f0-9]+\.png$/);
    assert.equal(res.body.image_url, '/uploads/club-posts/5-abc.png');
    assert.equal(connection.state.committed, true);
  } finally {
    connection.restore();
    restoreDb();
  }
});

test('createClubPost rechaza una imagen inválida', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('FROM clubs c') && sql.includes('LEFT JOIN club_members')) {
      return [[accessRow()]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.createClubPost(
      { user: { id: 1 }, params: { id: '5' }, body: { content: '', image: 'data:image/png;base64,####' } },
      res
    );
    assert.equal(res.statusCode, 400);
    assert.match(res.body.error, /Imagen inválida/);
  } finally {
    restoreDb();
  }
});

test('setClubPostReaction rechaza reacciones fuera de la lista permitida', async () => {
  const restoreDb = mockQuery(async () => {
    throw new Error('No debería consultar la DB');
  });

  try {
    const res = createRes();
    await socialController.setClubPostReaction(
      { user: { id: 1 }, params: { id: '5', postId: '9' }, body: { reaction: 'angry' } },
      res
    );
    assert.equal(res.statusCode, 400);
    assert.match(res.body.error, /Reacción inválida/);
  } finally {
    restoreDb();
  }
});

test('setClubPostReaction requiere membresía en el club', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('FROM clubs c') && sql.includes('LEFT JOIN club_members')) {
      return [[accessRow({ role: null })]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.setClubPostReaction(
      { user: { id: 1 }, params: { id: '5', postId: '9' }, body: { reaction: 'love' } },
      res
    );
    assert.equal(res.statusCode, 403);
  } finally {
    restoreDb();
  }
});

test('setClubPostReaction reemplaza la reacción del usuario y devuelve el resumen', async () => {
  let reactionParams;
  let upsertSql;
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.includes('FROM clubs c') && sql.includes('LEFT JOIN club_members')) {
      return [[accessRow()]];
    }
    if (sql.startsWith('SELECT id FROM club_posts')) {
      return [[{ id: 9 }]];
    }
    if (sql.startsWith('INSERT INTO club_post_reactions')) {
      upsertSql = sql;
      reactionParams = params;
      return [{}];
    }
    if (sql.includes('SELECT reaction_type, COUNT(DISTINCT user_id)')) {
      return [[
        { reaction_type: 'love', count: 3, reacted: 1 },
        { reaction_type: 'like', count: 1, reacted: 0 }
      ]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.setClubPostReaction(
      { user: { id: 1 }, params: { id: '5', postId: '9' }, body: { reaction: 'love' } },
      res
    );
    assert.equal(res.statusCode, 200);
    assert.deepEqual(reactionParams, [9, 1, 'love']);
    assert.match(upsertSql, /ON DUPLICATE KEY UPDATE/);
    assert.deepEqual(res.body, {
      post_id: 9,
      reactions: { love: 3, like: 1 },
      my_reaction: 'love'
    });
  } finally {
    restoreDb();
  }
});

test('deleteClubPostReaction elimina solo la reacción del usuario', async () => {
  let deleteParams;
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.includes('FROM clubs c') && sql.includes('LEFT JOIN club_members')) {
      return [[accessRow()]];
    }
    if (sql.startsWith('SELECT id FROM club_posts')) {
      return [[{ id: 9 }]];
    }
    if (sql.startsWith('DELETE FROM club_post_reactions')) {
      deleteParams = params;
      return [{}];
    }
    if (sql.includes('SELECT reaction_type, COUNT(DISTINCT user_id)')) {
      return [[{ reaction_type: 'love', count: 2, reacted: 0 }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.deleteClubPostReaction(
      { user: { id: 1 }, params: { id: '5', postId: '9' } },
      res
    );
    assert.equal(res.statusCode, 200);
    assert.deepEqual(deleteParams, [9, 1]);
    assert.deepEqual(res.body, {
      post_id: 9,
      reactions: { love: 2 },
      my_reaction: null
    });
  } finally {
    restoreDb();
  }
});

test('setClubPostReaction devuelve 404 si la publicación no es del club', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('FROM clubs c') && sql.includes('LEFT JOIN club_members')) {
      return [[accessRow()]];
    }
    if (sql.startsWith('SELECT id FROM club_posts')) return [[]];
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.setClubPostReaction(
      { user: { id: 1 }, params: { id: '5', postId: '99' }, body: { reaction: 'wow' } },
      res
    );
    assert.equal(res.statusCode, 404);
    assert.match(res.body.error, /Publicación no encontrada/);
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

test('getClubMessages expone nextCursor con el id más viejo de la página', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('FROM clubs c') && sql.includes('LEFT JOIN club_members')) {
      return [[accessRow()]];
    }
    if (sql.includes('FROM club_messages m')) {
      // ORDER BY id DESC con limit+1 filas: id 6 (más nuevo) hasta id 4.
      return [[
        { id: 6, club_id: 5, user_id: 3, content: 'Tercero', created_at: '2026-12-25T10:02:00.000Z', username: 'caro', avatar_url: null },
        { id: 5, club_id: 5, user_id: 1, content: 'Segundo', created_at: '2026-12-25T10:01:00.000Z', username: 'ana', avatar_url: null },
        { id: 4, club_id: 5, user_id: 1, content: 'Primero', created_at: '2026-12-25T10:00:00.000Z', username: 'ana', avatar_url: null }
      ]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.getClubMessages(
      { user: { id: 1 }, params: { id: '5' }, query: { limit: '2' } },
      res
    );
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.hasMore, true);
    // La página (desc por id) es [6, 5]; el cursor debe apuntar al más viejo (5),
    // no al más nuevo, para no repetir la misma página al paginar.
    assert.equal(res.body.nextCursor, 5);
    assert.deepEqual(res.body.messages.map((m) => m.id), [5, 6]);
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
    if (sql.startsWith('SELECT id, user_id, image_url FROM club_posts')) {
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
    if (sql.startsWith('SELECT id, user_id, image_url FROM club_posts')) {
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

test('getClub devuelve 403 para un club privado sin membresía', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('EXISTS(SELECT 1 FROM club_members cme')) {
      return [[{ id: 5, name: 'Secreto', owner_id: 2, is_private: 1, member_count: 3, joined: 0 }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.getClub({ user: { id: 1 }, params: { id: '5' } }, res);
    assert.equal(res.statusCode, 403);
    assert.match(res.body.error, /privado/);
  } finally {
    restoreDb();
  }
});

test('joinClub rechaza unirse a un club privado', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.startsWith('SELECT id, is_private FROM clubs WHERE id = ?')) {
      return [[{ id: 5, is_private: 1 }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.joinClub({ user: { id: 1 }, params: { id: '5' } }, res);
    assert.equal(res.statusCode, 403);
    assert.match(res.body.error, /privado/);
  } finally {
    restoreDb();
  }
});

test('getClubs filtra privados por membresía y expone is_private', async () => {
  let capturedSql = '';
  const restoreDb = mockQuery(async (sql) => {
    capturedSql = sql;
    return [[
      { id: 1, name: 'Público', owner_id: 2, is_private: 0, member_count: 5, joined: 0 },
      { id: 2, name: 'Privado', owner_id: 2, is_private: 1, member_count: 2, joined: 1 }
    ]];
  });

  try {
    const res = createRes();
    await socialController.getClubs({ user: { id: 1 }, query: {} }, res);
    assert.match(capturedSql, /c\.is_private = 0 OR EXISTS/);
    assert.match(capturedSql, /cmv\.user_id = \?/);
    assert.equal(res.body.clubs[0].is_private, false);
    assert.equal(res.body.clubs[1].is_private, true);
  } finally {
    restoreDb();
  }
});

test('getClubs con visibility=public solo devuelve clubes públicos', async () => {
  let capturedSql = '';
  const restoreDb = mockQuery(async (sql) => {
    capturedSql = sql;
    return [[]];
  });

  try {
    const res = createRes();
    await socialController.getClubs({ user: { id: 1 }, query: { visibility: 'public' } }, res);
    assert.match(capturedSql, /c\.is_private = 0/);
    assert.doesNotMatch(capturedSql, /cmv\.user_id/);
  } finally {
    restoreDb();
  }
});

test('inviteToClub rechaza a quien no es dueño', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('LEFT JOIN club_members')) {
      return [[{ id: 5, club_name: 'Secreto', owner_id: 2, role: 'member' }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.inviteToClub(
      { user: { id: 1 }, params: { id: '5' }, body: { username: 'amiga' } },
      res
    );
    assert.equal(res.statusCode, 403);
    assert.match(res.body.error, /dueño/);
  } finally {
    restoreDb();
  }
});

test('respondClubInvitation aceptada agrega al usuario como miembro', async () => {
  const originalGetConnection = db.getConnection;
  const queries = [];
  const connection = {
    async beginTransaction() {},
    async commit() {},
    async rollback() {},
    release() {},
    async query(sql, params) {
      queries.push({ sql, params });
      if (sql.startsWith('INSERT IGNORE INTO club_members')) return [{}];
      if (sql.startsWith('UPDATE club_invitations')) return [{}];
      throw new Error(`Query no esperada: ${sql}`);
    }
  };
  db.getConnection = async () => connection;

  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('FROM club_invitations ci')) {
      return [[{ id: 3, club_id: 5, invitee_id: 1, status: 'pending', club_name: 'Secreto' }]];
    }
    if (sql.includes('EXISTS(SELECT 1 FROM club_members cme')) {
      return [[{ id: 5, name: 'Secreto', owner_id: 2, is_private: 1, member_count: 2, joined: 1 }]];
    }
    if (sql.includes('FROM club_members cm')) {
      return [[{ user_id: 1, username: 'yo', role: 'member', joined_at: '2026-01-02T00:00:00.000Z' }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.respondClubInvitation(
      { user: { id: 1 }, params: { invitationId: '3' }, body: { accept: true } },
      res
    );
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.status, 'accepted');
    const insert = queries.find((query) => query.sql.startsWith('INSERT IGNORE INTO club_members'));
    assert.deepEqual(insert.params, [5, 1]);
    const update = queries.find((query) => query.sql.startsWith('UPDATE club_invitations'));
    assert.deepEqual(update.params, [3]);
  } finally {
    db.getConnection = originalGetConnection;
    restoreDb();
  }
});

test('respondClubInvitation no permite responder invitaciones ajenas', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('FROM club_invitations ci')) {
      return [[{ id: 3, club_id: 5, invitee_id: 9, status: 'pending', club_name: 'Secreto' }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.respondClubInvitation(
      { user: { id: 1 }, params: { invitationId: '3' }, body: { accept: true } },
      res
    );
    assert.equal(res.statusCode, 403);
  } finally {
    restoreDb();
  }
});

test('updateClub rechaza a quien no es dueño', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.startsWith('SELECT id, name, description, is_private, avatar_url, cover_url, owner_id FROM clubs')) {
      return [[{ id: 5, name: 'Club', description: null, is_private: 0, avatar_url: null, cover_url: null, owner_id: 2 }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.updateClub(
      { user: { id: 1 }, params: { id: '5' }, body: { name: 'Nuevo nombre' } },
      res
    );
    assert.equal(res.statusCode, 403);
    assert.match(res.body.error, /dueño/);
  } finally {
    restoreDb();
  }
});

test('updateClub del dueño actualiza campos e imágenes https', async () => {
  const queries = [];
  const restoreDb = mockQuery(async (sql, params) => {
    queries.push({ sql, params });
    if (sql.startsWith('SELECT id, name, description, is_private, avatar_url, cover_url, owner_id FROM clubs')) {
      return [[{ id: 5, name: 'Viejo', description: 'desc', is_private: 0, avatar_url: null, cover_url: null, owner_id: 1 }]];
    }
    if (sql.includes('SELECT id FROM clubs WHERE LOWER(name)')) {
      return [[]];
    }
    if (sql.startsWith('UPDATE clubs SET name')) {
      return [{}];
    }
    if (sql.includes('FROM clubs c') && sql.includes('WHERE c.id = ?')) {
      return [[{
        id: 5, name: 'Nuevo', description: 'desc', owner_id: 1, is_private: 0,
        avatar_url: 'https://cdn.example/avatar.png', cover_url: null,
        owner_username: 'ana', owner_avatar: null, member_count: 1, joined: 1
      }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.updateClub(
      {
        user: { id: 1 },
        params: { id: '5' },
        body: { name: 'Nuevo', is_private: true, avatar_url: 'https://cdn.example/avatar.png' }
      },
      res
    );
    assert.equal(res.statusCode, 200);
    const update = queries.find((q) => q.sql.startsWith('UPDATE clubs SET name'));
    assert.deepEqual(update.params, ['Nuevo', 'desc', true, 'https://cdn.example/avatar.png', null, 5]);
  } finally {
    restoreDb();
  }
});

test('updateClub valida nombre corto', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.startsWith('SELECT id, name, description, is_private, avatar_url, cover_url, owner_id FROM clubs')) {
      return [[{ id: 5, name: 'Viejo', description: null, is_private: 0, avatar_url: null, cover_url: null, owner_id: 1 }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.updateClub(
      { user: { id: 1 }, params: { id: '5' }, body: { name: 'ab' } },
      res
    );
    assert.equal(res.statusCode, 400);
  } finally {
    restoreDb();
  }
});
