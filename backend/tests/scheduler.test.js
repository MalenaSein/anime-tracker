const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const db = require('../config/database');

const backendDir = path.resolve(__dirname, '..');

let sendResult = true;
const sent = [];

// Se reemplaza el servicio de push para no depender de web-push ni de la DB.
const notificationServicePath = require.resolve(path.join(backendDir, 'services', 'pushNotificationService.js'));
require.cache[notificationServicePath] = {
  id: notificationServicePath,
  filename: notificationServicePath,
  loaded: true,
  exports: {
    sendEpisodeNotification: async (...args) => {
      sent.push(args);
      return sendResult;
    },
    sendPushToUser: async () => true,
    saveSubscription: async () => true
  }
};

const { runScheduledNotifications, formatScheduledFor } = require('../jobs/notificationScheduler');

function mockQuery(handler) {
  const original = db.query;
  db.query = handler;
  return () => {
    db.query = original;
  };
}

function scheduleRow(overrides = {}) {
  return {
    id: 11,
    user_id: 1,
    anime_id: 2,
    day: 0,
    hour: 9,
    minute: 0,
    anime_nombre: 'Naruto',
    user_email: 'ana@example.com',
    streaming_url: null,
    streaming_service: null,
    ...overrides
  };
}

test('formatScheduledFor formatea la fecha local a DATETIME', () => {
  const date = new Date(2026, 0, 5, 7, 3, 0);
  assert.equal(formatScheduledFor(date), '2026-01-05 07:03:00');
});

test('runScheduledNotifications reclama la ocurrencia y no reenvía duplicados', async () => {
  sent.length = 0;
  sendResult = true;
  const claimed = new Set();
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.includes('FROM schedules s')) {
      return [[scheduleRow({ id: 21 })]];
    }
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
    if (sql.startsWith('INSERT INTO notifications')) {
      return [{ insertId: 1 }];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    await runScheduledNotifications();
    await runScheduledNotifications();
    assert.equal(sent.length, 1, 'Debe enviar una sola notificación');
    assert.equal(claimed.size, 1, 'Debe reclamar una sola ocurrencia');
  } finally {
    restoreDb();
  }
});

test('runScheduledNotifications usa la DB para deduplicar si el envío falla', async () => {
  sent.length = 0;
  sendResult = false;
  const claimed = new Set();
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.includes('FROM schedules s')) {
      return [[scheduleRow({ id: 22 })]];
    }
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
    if (sql.startsWith('INSERT INTO notifications')) {
      return [{ insertId: 1 }];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    await runScheduledNotifications();
    await runScheduledNotifications();
    assert.equal(sent.length, 1, 'El segundo intento no debe reenviar');
    assert.equal(claimed.size, 1);
  } finally {
    restoreDb();
    sendResult = true;
  }
});

test('runScheduledNotifications no envía si no hay horarios para el minuto', async () => {
  sent.length = 0;
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('FROM schedules s')) return [[]];
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    await runScheduledNotifications();
    assert.equal(sent.length, 0);
  } finally {
    restoreDb();
  }
});

test('runScheduledNotifications registra la notificación in-app del episodio', async () => {
  sent.length = 0;
  sendResult = true;
  const inApp = [];
  const restoreDb = mockQuery(async (sql, params) => {
    if (sql.includes('FROM schedules s')) {
      return [[scheduleRow({ id: 31, user_id: 7, anime_id: 3, anime_nombre: 'Bleach' })]];
    }
    if (sql.startsWith('INSERT INTO schedule_notifications')) {
      return [{}];
    }
    if (sql.startsWith('INSERT INTO notifications')) {
      inApp.push(params);
      return [{ insertId: 99 }];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    await runScheduledNotifications();
    assert.equal(inApp.length, 1, 'Debe insertar una notificación in-app');
    assert.equal(inApp[0][0], 7, 'Debe asociarla al usuario del horario');
    assert.equal(inApp[0][2], 'calendar', 'Debe usar el tipo calendar');
    assert.match(inApp[0][4], /Bleach/);
  } finally {
    restoreDb();
  }
});
