const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const db = require('../config/database');

const backendDir = path.resolve(__dirname, '..');

const sent = [];

// Se reemplaza el servicio de push para no depender de web-push ni de la DB.
const notificationServicePath = require.resolve(path.join(backendDir, 'services', 'pushNotificationService.js'));
require.cache[notificationServicePath] = {
  id: notificationServicePath,
  filename: notificationServicePath,
  loaded: true,
  exports: {
    sendPushToUser: async (...args) => {
      sent.push(args);
      return true;
    },
    saveSubscription: async () => true
  }
};

const {
  runScheduledNotifications,
  formatScheduledFor,
  getLocalTime,
  isWithinWindow,
  getOccurrence
} = require('../jobs/notificationScheduler');

function mockQuery(handler) {
  const original = db.query;
  db.query = handler;
  return () => {
    db.query = original;
  };
}

// Construye un horario que cae en "ahora" en la zona del scheduler, para que
// la ventana de recuperación lo tome de forma determinista.
function currentScheduleRow(overrides = {}) {
  const local = getLocalTime();
  return {
    id: 11,
    user_id: 1,
    anime_id: 2,
    day: (local.getDay() + 6) % 7,
    hour: local.getHours(),
    minute: local.getMinutes(),
    anime_nombre: 'Naruto',
    anime_imagen: 'https://img.example/naruto.jpg',
    streaming_url: null,
    streaming_service: null,
    ...overrides
  };
}

function baseQueryMock(extra = {}) {
  return async (sql, params) => {
    if (sql.includes('FROM notification_settings')) return [[{ enabled: 1 }]];
    if (extra.handler) {
      const result = await extra.handler(sql, params);
      if (result !== undefined) return result;
    }
    throw new Error(`Query no esperada: ${sql}`);
  };
}

test('formatScheduledFor formatea la fecha local a DATETIME', () => {
  const date = new Date(2026, 0, 5, 7, 3, 0);
  assert.equal(formatScheduledFor(date), '2026-01-05 07:03:00');
});

test('isWithinWindow acepta el minuto exacto y rechaza fuera de ventana', () => {
  const local = new Date(2026, 0, 5, 10, 3, 0); // lunes 10:03
  const day = (local.getDay() + 6) % 7;
  assert.equal(isWithinWindow({ day, hour: 10, minute: 0 }, local, 5), true);
  assert.equal(isWithinWindow({ day, hour: 9, minute: 45 }, local, 5), false);
  assert.equal(isWithinWindow({ day: (day + 1) % 7, hour: 10, minute: 0 }, local, 5), false);
});

test('getOccurrence usa el día/hora del horario', () => {
  const local = new Date(2026, 0, 5, 10, 3, 0);
  assert.equal(getOccurrence({ hour: 10, minute: 0 }, local), '2026-01-05 10:00:00');
});

test('runScheduledNotifications reclama la ocurrencia y no reenvía duplicados', async () => {
  sent.length = 0;
  const claimed = new Set();
  const restoreDb = mockQuery(baseQueryMock({
    handler: async (sql, params) => {
      if (sql.includes('FROM schedules s')) return [[currentScheduleRow({ id: 21 })]];
      if (sql.startsWith('INSERT INTO schedule_notifications')) {
        const key = `${params[0]}-${params[1]}`;
        if (claimed.has(key)) {
          const error = new Error('duplicado');
          error.code = 'ER_DUP_ENTRY';
          throw error;
        }
        claimed.add(key);
        return [{}];
      }
      if (sql.startsWith('INSERT INTO notifications')) return [{ insertId: 1 }];
      return undefined;
    }
  }));

  try {
    await runScheduledNotifications();
    await runScheduledNotifications();
    assert.equal(claimed.size, 1, 'Debe reclamar una sola ocurrencia');
    assert.equal(sent.length, 1, 'Debe enviar un solo push');
  } finally {
    restoreDb();
  }
});

test('runScheduledNotifications registra la notificación in-app del episodio', async () => {
  sent.length = 0;
  const inApp = [];
  const restored = mockQuery(baseQueryMock({
    handler: async (sql, params) => {
      if (sql.includes('FROM schedules s')) {
        return [[currentScheduleRow({ id: 31, user_id: 7, anime_id: 3, anime_nombre: 'Bleach' })]];
      }
      if (sql.startsWith('INSERT INTO schedule_notifications')) return [{}];
      if (sql.startsWith('INSERT INTO notifications')) {
        inApp.push(params);
        return [{ insertId: 99 }];
      }
      return undefined;
    }
  }));

  try {
    await runScheduledNotifications();
    assert.equal(inApp.length, 1, 'Debe insertar una notificación in-app');
    assert.equal(inApp[0][0], 7, 'Debe asociarla al usuario del horario');
    assert.equal(inApp[0][2], 'calendar', 'Debe usar el tipo calendar');
    assert.equal(inApp[0][6], 3, 'Debe guardar el anime_id');
    assert.equal(inApp[0][5], '?view=calendar', 'Sin streaming debe caer al calendario de la app');
    assert.match(inApp[0][4], /Bleach/);
  } finally {
    restored();
  }
});

test('runScheduledNotifications usa la home del servicio si no hay URL específica', async () => {
  sent.length = 0;
  const inApp = [];
  const restored = mockQuery(baseQueryMock({
    handler: async (sql, params) => {
      if (sql.includes('FROM schedules s')) {
        return [[currentScheduleRow({
          id: 51,
          user_id: 8,
          anime_id: 4,
          anime_nombre: 'One Piece',
          streaming_url: '',
          streaming_home: 'https://www.crunchyroll.com',
          streaming_service: 'Crunchyroll'
        })]];
      }
      if (sql.startsWith('INSERT INTO schedule_notifications')) return [{}];
      if (sql.startsWith('INSERT INTO notifications')) {
        inApp.push(params);
        return [{ insertId: 100 }];
      }
      return undefined;
    }
  }));

  try {
    await runScheduledNotifications();
    assert.equal(inApp.length, 1, 'Debe insertar una notificación in-app');
    assert.equal(inApp[0][5], 'https://www.crunchyroll.com', 'Debe guardar la home del servicio');
    assert.equal(sent.length, 1, 'Debe enviar un push');
    assert.equal(sent[0][1].targetUrl, 'https://www.crunchyroll.com', 'El push debe abrir Crunchyroll');
  } finally {
    restored();
  }
});

test('runScheduledNotifications no envía si el horario no cae en la ventana', async () => {
  sent.length = 0;
  const local = getLocalTime();
  const otherDay = (local.getDay() + 6 + 1) % 7; // nunca es el día actual
  const restoreDb = mockQuery(baseQueryMock({
    handler: async (sql) => {
      if (sql.includes('FROM schedules s')) {
        return [[currentScheduleRow({ id: 41, day: otherDay })]];
      }
      return undefined;
    }
  }));

  try {
    await runScheduledNotifications();
    assert.equal(sent.length, 0);
  } finally {
    restoreDb();
  }
});
