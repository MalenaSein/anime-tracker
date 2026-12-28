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

test('searchUsers exige al menos 2 caracteres', async () => {
  const res = createRes();
  await socialController.searchUsers({ user: { id: 1 }, query: { q: 'a' } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /2 caracteres/);
});

test('searchUsers calcula el estado de amistad', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('FROM usuarios u') && sql.includes('u.username LIKE')) {
      return [[
        { id: 2, username: 'ana', avatar_url: null, status: 'accepted', requester_id: 1 },
        { id: 3, username: 'beto', avatar_url: null, status: 'pending', requester_id: 1 },
        { id: 4, username: 'caro', avatar_url: null, status: 'pending', requester_id: 4 },
        { id: 5, username: 'dani', avatar_url: null, status: null, requester_id: null }
      ]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.searchUsers({ user: { id: 1 }, query: { q: 'an' } }, res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.users.map((u) => u.friendship), [
      'friends', 'outgoing', 'incoming', 'none'
    ]);
  } finally {
    restoreDb();
  }
});

test('sendFriendRequest no permite agregarse a sí mismo', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.startsWith('SELECT id, username FROM usuarios WHERE username = ?')) {
      return [[{ id: 1, username: 'ana' }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.sendFriendRequest({ user: { id: 1 }, body: { username: 'ana' } }, res);
    assert.equal(res.statusCode, 400);
    assert.match(res.body.error, /vos mismo/);
  } finally {
    restoreDb();
  }
});

test('sendFriendRequest crea una solicitud pendiente y notifica al destinatario', async () => {
  let inserted;
  let notification;
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.startsWith('SELECT id, username FROM usuarios WHERE username = ?')) {
      return [[{ id: 2, username: 'beto' }]];
    }
    if (sql.includes('FROM friendships')) return [[]];
    if (sql.startsWith('INSERT INTO friendships')) {
      inserted = params;
      return [{ insertId: 1 }];
    }
    if (sql.includes('FROM notification_settings')) {
      return [[{ enabled: 1 }]];
    }
    if (sql.startsWith('INSERT INTO notifications')) {
      notification = params;
      return [{ insertId: 12 }];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.sendFriendRequest(
      { user: { id: 1, username: 'ana' }, body: { username: 'beto' } },
      res
    );
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.status, 'pending');
    assert.deepEqual(inserted, [1, 2]);
    assert.deepEqual(notification, [
      2, 1, 'friend_request', 'Nueva solicitud de amistad',
      'ana te envió una solicitud de amistad', '?social=friends',
      null, null, 1
    ]);
  } finally {
    restoreDb();
  }
});

test('sendFriendRequest acepta automáticamente una solicitud inversa pendiente y notifica', async () => {
  let updatedId;
  let notification;
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.startsWith('SELECT id, username FROM usuarios WHERE username = ?')) {
      return [[{ id: 2, username: 'beto' }]];
    }
    if (sql.includes('FROM friendships')) {
      return [[{ id: 9, requester_id: 2, addressee_id: 1, status: 'pending' }]];
    }
    if (sql.startsWith('UPDATE friendships')) {
      updatedId = params[0];
      return [{}];
    }
    if (sql.includes('FROM notification_settings')) {
      return [[{ enabled: 1 }]];
    }
    if (sql.startsWith('INSERT INTO notifications')) {
      notification = params;
      return [{ insertId: 13 }];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.sendFriendRequest(
      { user: { id: 1, username: 'ana' }, body: { username: 'beto' } },
      res
    );
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.status, 'accepted');
    assert.equal(updatedId, 9);
    assert.deepEqual(notification, [
      2, 1, 'friend_accepted', 'Solicitud de amistad aceptada',
      'ana aceptó tu solicitud de amistad', '?social=friends',
      null, null, 1
    ]);
  } finally {
    restoreDb();
  }
});

test('respondFriendRequest acepta la solicitud y notifica al solicitante', async () => {
  let notification;
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.includes('SELECT id, status, requester_id FROM friendships')) {
      return [[{ id: 11, status: 'pending', requester_id: 8 }]];
    }
    if (sql.startsWith('UPDATE friendships')) return [{}];
    if (sql.includes('FROM notification_settings')) {
      return [[{ enabled: 1 }]];
    }
    if (sql.startsWith('INSERT INTO notifications')) {
      notification = params;
      return [{ insertId: 14 }];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.respondFriendRequest(
      { user: { id: 1, username: 'ana' }, body: { request_id: 11, accept: true } },
      res
    );
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.status, 'accepted');
    assert.deepEqual(notification, [
      8, 1, 'friend_accepted', 'Solicitud de amistad aceptada',
      'ana aceptó tu solicitud de amistad', '?social=friends',
      null, null, 1
    ]);
  } finally {
    restoreDb();
  }
});

test('getFriends devuelve amigos y solicitudes', async () => {
  let call = 0;
  const restoreDb = mockQuery(async (sql) => {
    call += 1;
    if (call === 1) return [[{ friendship_id: 1, user_id: 2, username: 'beto' }]];
    if (call === 2) return [[{ request_id: 3, user_id: 4, username: 'caro' }]];
    if (call === 3) return [[]];
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.getFriends({ user: { id: 1 } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.friendsCount, 1);
    assert.equal(res.body.incoming.length, 1);
    assert.equal(res.body.outgoing.length, 0);
  } finally {
    restoreDb();
  }
});

test('leaveClub impide que el dueño abandone el club', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.startsWith('SELECT owner_id FROM clubs WHERE id = ?')) {
      return [[{ owner_id: 1 }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.leaveClub({ user: { id: 1 }, params: { id: '5' } }, res);
    assert.equal(res.statusCode, 400);
    assert.match(res.body.error, /dueño/);
  } finally {
    restoreDb();
  }
});

test('joinClub devuelve 404 si el club no existe', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.startsWith('SELECT id, is_private FROM clubs WHERE id = ?')) return [[]];
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.joinClub({ user: { id: 1 }, params: { id: '99' } }, res);
    assert.equal(res.statusCode, 404);
  } finally {
    restoreDb();
  }
});

test('deleteClub solo permite al dueño eliminar', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.startsWith('SELECT owner_id, avatar_url, cover_url FROM clubs WHERE id = ?')) {
      return [[{ owner_id: 2 }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.deleteClub({ user: { id: 1 }, params: { id: '5' } }, res);
    assert.equal(res.statusCode, 403);
  } finally {
    restoreDb();
  }
});

test('deleteClub borra las imágenes locales del club de la base', async () => {
  const avatarUrl = '/uploads/club-avatars/5-aaa.png';
  const coverUrl = '/uploads/club-covers/5-bbb.jpg';
  const deleted = [];
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.startsWith('SELECT owner_id, avatar_url, cover_url FROM clubs WHERE id = ?')) {
      return [[{ owner_id: 1, avatar_url: avatarUrl, cover_url: coverUrl }]];
    }
    if (sql.startsWith('SELECT image_url FROM club_posts')) return [[]];
    if (sql.startsWith('DELETE FROM clubs')) return [{}];
    if (sql.startsWith('DELETE FROM media')) {
      deleted.push(params[0]);
      return [{}];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.deleteClub({ user: { id: 1 }, params: { id: '5' } }, res);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(res.statusCode, 200);
    assert.deepEqual(deleted.sort(), [avatarUrl, coverUrl].sort());
  } finally {
    restoreDb();
  }
});

test('deleteClub borra también las imágenes de las publicaciones', async () => {
  const postImage = '/uploads/club-posts/5-ccc.png';
  const deleted = [];
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.startsWith('SELECT owner_id, avatar_url, cover_url FROM clubs WHERE id = ?')) {
      return [[{ owner_id: 1, avatar_url: null, cover_url: null }]];
    }
    if (sql.startsWith('SELECT image_url FROM club_posts')) {
      return [[{ image_url: postImage }]];
    }
    if (sql.startsWith('DELETE FROM clubs')) return [{}];
    if (sql.startsWith('DELETE FROM media')) {
      deleted.push(params[0]);
      return [{}];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await socialController.deleteClub({ user: { id: 1 }, params: { id: '5' } }, res);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(res.statusCode, 200);
    assert.deepEqual(deleted, [postImage]);
  } finally {
    restoreDb();
  }
});
