const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../config/database');
const {
  isValidPushEndpoint,
  normalizeSubscription,
  saveSubscription
} = require('../services/pushNotificationService');

const VALID_SUB = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/token-123',
  keys: { p256dh: 'key-material', auth: 'auth-material' }
};

test('isValidPushEndpoint solo acepta URLs https válidas y acotadas', () => {
  assert.equal(isValidPushEndpoint(VALID_SUB.endpoint), true);
  assert.equal(isValidPushEndpoint('http://insecure.example.com/x'), false);
  assert.equal(isValidPushEndpoint('no-es-url'), false);
  assert.equal(isValidPushEndpoint(''), false);
  assert.equal(isValidPushEndpoint(null), false);
  assert.equal(isValidPushEndpoint(`https://x.com/${'a'.repeat(600)}`), false);
});

test('normalizeSubscription exige endpoint y claves', () => {
  assert.deepEqual(normalizeSubscription(VALID_SUB), {
    endpoint: VALID_SUB.endpoint,
    keys: { p256dh: 'key-material', auth: 'auth-material' }
  });
  assert.equal(normalizeSubscription(null), null);
  assert.equal(normalizeSubscription({ endpoint: VALID_SUB.endpoint }), null);
  assert.equal(normalizeSubscription({ endpoint: VALID_SUB.endpoint, keys: { p256dh: 'x' } }), null);
});

test('saveSubscription rechaza suscripciones inválidas sin tocar la DB', async () => {
  const original = db.query;
  db.query = async () => {
    throw new Error('No debería consultar la DB');
  };
  try {
    await assert.rejects(
      () => saveSubscription(1, { endpoint: 'http://bad', keys: {} }),
      (error) => error.statusCode === 400 && error.code === 'INVALID_SUBSCRIPTION'
    );
  } finally {
    db.query = original;
  }
});

test('saveSubscription usa upsert por (user_id, endpoint) sin reasignar usuario', async () => {
  const original = db.query;
  const queries = [];
  db.query = async (sql, params) => {
    queries.push({ sql, params });
    return [{}];
  };
  try {
    await saveSubscription(7, VALID_SUB);
    assert.equal(queries.length, 1);
    assert.match(queries[0].sql, /ON DUPLICATE KEY UPDATE/);
    assert.doesNotMatch(queries[0].sql, /user_id = VALUES\(user_id\)/);
    assert.deepEqual(queries[0].params, [7, VALID_SUB.endpoint, 'key-material', 'auth-material']);
  } finally {
    db.query = original;
  }
});
