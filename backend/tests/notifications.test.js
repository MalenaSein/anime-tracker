const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../config/database');
const notificationController = require('../controllers/notificationController');
const notificationService = require('../services/notificationService');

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

test('list devuelve notificaciones con estado read y contador de no leídas', async () => {
  let call = 0;
  const restoreDb = mockQuery(async () => {
    call += 1;
    if (call === 1) {
      return [[
        { id: 2, type: 'friend_request', title: 'Nueva solicitud de amistad', body: 'beto te envió una solicitud', read_at: null },
        { id: 1, type: 'friend_accepted', title: 'Solicitud aceptada', body: 'ana aceptó tu solicitud', read_at: '2026-12-24 10:00:00' }
      ]];
    }
    return [[{ count: 1 }]];
  });

  try {
    const res = createRes();
    await notificationController.list({ user: { id: 1 } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.unreadCount, 1);
    assert.equal(res.body.notifications[0].read, false);
    assert.equal(res.body.notifications[1].read, true);
  } finally {
    restoreDb();
  }
});

test('list devuelve nextCursor cuando hay más páginas', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('FROM notifications n')) {
      return [[
        { id: 5, type: 'club_post', title: 'a', body: 'b', read_at: null },
        { id: 4, type: 'club_post', title: 'a', body: 'b', read_at: null },
        { id: 3, type: 'club_post', title: 'a', body: 'b', read_at: null }
      ]];
    }
    return [[{ count: 3 }]];
  });

  try {
    const res = createRes();
    await notificationController.list({ user: { id: 1 }, query: { limit: '2' } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.notifications.length, 2);
    assert.equal(res.body.notifications[1].id, 4);
    assert.equal(res.body.nextCursor, 4);
  } finally {
    restoreDb();
  }
});

test('markRead valida el id y actualiza solo la notificación del usuario', async () => {
  let updateParams;
  const restoreDb = mockQuery(async (sql, params) => {
    updateParams = params;
    return [{}];
  });

  try {
    const invalid = createRes();
    await notificationController.markRead({ user: { id: 1 }, params: { id: 'abc' } }, invalid);
    assert.equal(invalid.statusCode, 400);

    const res = createRes();
    await notificationController.markRead({ user: { id: 1 }, params: { id: '5' } }, res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(updateParams, [5, 1]);
  } finally {
    restoreDb();
  }
});

test('markAllRead marca como leídas solo las del usuario autenticado', async () => {
  let updateParams;
  const restoreDb = mockQuery(async (sql, params) => {
    updateParams = params;
    return [{}];
  });

  try {
    const res = createRes();
    await notificationController.markAllRead({ user: { id: 7 } }, res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(updateParams, [7]);
  } finally {
    restoreDb();
  }
});


test('getSettings devuelve valores por defecto si el usuario no tiene fila', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('FROM notification_settings')) return [[]];
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await notificationController.getSettings({ user: { id: 1 } }, res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.settings, {
      calendar_enabled: true,
      friend_requests_enabled: true,
      club_posts_enabled: true,
      club_chat_enabled: true,
      club_invites_enabled: true,
      direct_messages_enabled: true,
      watch_parties_enabled: true
    });
  } finally {
    restoreDb();
  }
});

test('updateSettings valida booleanos y guarda las preferencias', async () => {
  const queries = [];
  const restoreDb = mockQuery(async (sql, params) => {
    queries.push({ sql, params });
    if (sql.includes('SELECT calendar_enabled')) {
      return [[{
        calendar_enabled: 1,
        friend_requests_enabled: 1,
        club_posts_enabled: 1,
        club_chat_enabled: 1,
        club_invites_enabled: 1,
        direct_messages_enabled: 1,
        watch_parties_enabled: 1
      }]];
    }
    if (sql.startsWith('INSERT INTO notification_settings')) return [{}];
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const invalid = createRes();
    await notificationController.updateSettings(
      { user: { id: 1 }, body: { club_chat_enabled: 'no' } },
      invalid
    );
    assert.equal(invalid.statusCode, 400);

    const res = createRes();
    await notificationController.updateSettings(
      { user: { id: 1 }, body: { calendar_enabled: false, club_chat_enabled: false } },
      res
    );
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.settings.calendar_enabled, false);
    assert.equal(res.body.settings.club_chat_enabled, false);
    assert.equal(res.body.settings.club_posts_enabled, true);
    const insert = queries.find((query) => query.sql.startsWith('INSERT INTO notification_settings'));
    assert.deepEqual(insert.params, [1, false, true, true, false, true, true, true]);
  } finally {
    restoreDb();
  }
});

test('notifyUser no crea ni envía notificaciones si la categoría está desactivada', async () => {
  let inserted = false;
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('FROM notification_settings')) return [[{ enabled: 0 }]];
    if (sql.startsWith('INSERT INTO notifications')) {
      inserted = true;
      return [{ insertId: 1 }];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const result = await notificationService.notifyUser({
      userId: 1,
      type: 'club_chat',
      title: 'Nuevo mensaje',
      body: 'Hola'
    });
    assert.equal(result, null);
    assert.equal(inserted, false);
  } finally {
    restoreDb();
  }
});

test('notifyUser envía si la categoría está activada', async () => {
  let inserted = false;
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('FROM notification_settings')) return [[{ enabled: 1 }]];
    if (sql.startsWith('INSERT INTO notifications')) {
      inserted = true;
      return [{ insertId: 5 }];
    }
    return [[]];
  });

  try {
    const result = await notificationService.notifyUser({
      userId: 1,
      type: 'club_post',
      title: 'Nueva publicación',
      body: 'Hola'
    });
    assert.equal(result.id, 5);
    assert.equal(inserted, true);
  } finally {
    restoreDb();
  }
});

test('clampText recorta títulos y cuerpos a los límites de la tabla', () => {
  assert.equal(notificationService.TITLE_MAX, 150);
  assert.equal(notificationService.BODY_MAX, 500);
  assert.equal(notificationService.clampText('x'.repeat(200), 150).length, 150);
  assert.equal(notificationService.clampText('x'.repeat(600), 500).length, 500);
  assert.equal(notificationService.clampText(null, 150), '');
});

test('createNotification trunca title/body antes de insertar', async () => {
  let insertedParams;
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.startsWith('INSERT INTO notifications')) {
      insertedParams = params;
      return [{ insertId: 42 }];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    await notificationService.createNotification({
      userId: 1,
      type: 'calendar',
      title: `🎬 Nuevo episodio: ${'a'.repeat(300)}`,
      body: 'b'.repeat(800),
      animeId: 7
    });
    assert.equal(insertedParams[3].length, 150);
    assert.equal(insertedParams[4].length, 500);
    assert.equal(insertedParams[6], 7);
  } finally {
    restoreDb();
  }
});

test('notifyUser agrupa mensajes privados del mismo remitente', async () => {
  let updatedParams;
  let inserted = false;
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.includes('FROM notification_settings')) return [[{ enabled: 1 }]];
    if (sql.includes("type = 'direct_message'") && sql.includes('read_at IS NULL')) {
      return [[{ id: 77, count: 2 }]];
    }
    if (sql.startsWith('UPDATE notifications')) {
      updatedParams = params;
      return [{}];
    }
    if (sql.startsWith('INSERT INTO notifications')) {
      inserted = true;
      return [{ insertId: 78 }];
    }
    return [[]];
  });

  try {
    const result = await notificationService.notifyUser({
      userId: 1,
      actorId: 5,
      type: 'direct_message',
      title: 'Mensaje de ana',
      body: 'segundo mensaje',
      link: '?social=friends&chat=5',
      group: true
    });
    assert.equal(inserted, false, 'No debe insertar una fila nueva');
    assert.equal(result.id, 77);
    assert.equal(result.count, 3);
    assert.equal(updatedParams[2], 3);
  } finally {
    restoreDb();
  }
});
