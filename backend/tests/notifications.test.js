const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../config/database');
const notificationController = require('../controllers/notificationController');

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
