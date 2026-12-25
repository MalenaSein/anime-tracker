const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../config/database');
const scheduleController = require('../controllers/scheduleController');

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

test('updateSchedule permite cambiar anime, día, hora y minuto', async () => {
  let updateParams;
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.includes('SELECT * FROM schedules WHERE id = ? AND user_id = ?')) {
      return [[{ id: 5, user_id: 1, anime_id: 2, day: 1, hour: 10, minute: 0, notification_enabled: 1 }]];
    }
    if (sql.includes('SELECT id FROM animes WHERE id = ? AND user_id = ?')) {
      return [[{ id: 9 }]];
    }
    if (sql.startsWith('UPDATE schedules')) {
      updateParams = params;
      return [{ affectedRows: 1 }];
    }
    if (sql.includes('JOIN animes a ON s.anime_id = a.id')) {
      return [[{ id: 5, anime_id: 9, day: 3, hour: 20, minute: 30, notification_enabled: 1, anime_nombre: 'Bleach' }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await scheduleController.updateSchedule(
      { user: { id: 1 }, params: { id: '5' }, body: { anime_id: 9, day: 3, hour: 20, minute: 30 } },
      res
    );
    assert.equal(res.statusCode, 200);
    assert.deepEqual(updateParams, [9, 3, 20, 30, 1, 5, 1]);
    assert.equal(res.body.day, 3);
  } finally {
    restoreDb();
  }
});

test('updateSchedule rechaza valores inválidos', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('SELECT * FROM schedules WHERE id = ? AND user_id = ?')) {
      return [[{ id: 5, user_id: 1, anime_id: 2, day: 1, hour: 10, minute: 0, notification_enabled: 1 }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const invalidDay = createRes();
    await scheduleController.updateSchedule({ user: { id: 1 }, params: { id: '5' }, body: { day: 9 } }, invalidDay);
    assert.equal(invalidDay.statusCode, 400);

    const invalidHour = createRes();
    await scheduleController.updateSchedule({ user: { id: 1 }, params: { id: '5' }, body: { hour: 30 } }, invalidHour);
    assert.equal(invalidHour.statusCode, 400);

    const invalidMinute = createRes();
    await scheduleController.updateSchedule({ user: { id: 1 }, params: { id: '5' }, body: { minute: 7 } }, invalidMinute);
    assert.equal(invalidMinute.statusCode, 400);
  } finally {
    restoreDb();
  }
});

test('updateSchedule maneja el horario duplicado', async () => {
  const duplicateError = new Error('duplicado');
  duplicateError.code = 'ER_DUP_ENTRY';
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('SELECT * FROM schedules WHERE id = ? AND user_id = ?')) {
      return [[{ id: 5, user_id: 1, anime_id: 2, day: 1, hour: 10, minute: 0, notification_enabled: 1 }]];
    }
    if (sql.startsWith('UPDATE schedules')) throw duplicateError;
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await scheduleController.updateSchedule({ user: { id: 1 }, params: { id: '5' }, body: { hour: 11 } }, res);
    assert.equal(res.statusCode, 400);
    assert.match(res.body.error, /Ya existe un horario/);
  } finally {
    restoreDb();
  }
});

test('updateSchedule devuelve 404 si el horario no es del usuario', async () => {
  const restoreDb = mockQuery(async () => [[]]);
  try {
    const res = createRes();
    await scheduleController.updateSchedule({ user: { id: 1 }, params: { id: '5' }, body: { hour: 11 } }, res);
    assert.equal(res.statusCode, 404);
  } finally {
    restoreDb();
  }
});

test('createSchedule rechaza cuando se alcanza el tope de horarios', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('SELECT id FROM animes WHERE id = ? AND user_id = ?')) {
      return [[{ id: 9 }]];
    }
    if (sql.includes('COUNT(*) AS total FROM schedules')) {
      return [[{ total: 100 }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await scheduleController.createSchedule(
      { user: { id: 1 }, body: { anime_id: 9, day: 1, hour: 10, minute: 0 } },
      res
    );
    assert.equal(res.statusCode, 409);
    assert.match(res.body.error, /máximo de 100 horarios/);
  } finally {
    restoreDb();
  }
});

test('createSchedule inserta cuando está por debajo del tope', async () => {
  let insertParams;
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.includes('SELECT id FROM animes WHERE id = ? AND user_id = ?')) {
      return [[{ id: 9 }]];
    }
    if (sql.includes('COUNT(*) AS total FROM schedules')) {
      return [[{ total: 4 }]];
    }
    if (sql.startsWith('INSERT INTO schedules')) {
      insertParams = params;
      return [{ insertId: 12 }];
    }
    if (sql.includes('JOIN animes a ON s.anime_id = a.id')) {
      return [[{ id: 12, anime_id: 9, day: 1, hour: 10, minute: 0, anime_nombre: 'Bleach' }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await scheduleController.createSchedule(
      { user: { id: 1 }, body: { anime_id: 9, day: 1, hour: 10, minute: 0 } },
      res
    );
    assert.equal(res.statusCode, 201);
    assert.deepEqual(insertParams, [1, 9, 1, 10, 0, true]);
  } finally {
    restoreDb();
  }
});
