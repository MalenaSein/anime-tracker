const test = require('node:test');
const assert = require('node:assert/strict');

function mockModule(modulePath, exports) {
  const resolved = require.resolve(modulePath);
  const previous = require.cache[resolved];
  require.cache[resolved] = { id: resolved, filename: resolved, loaded: true, exports };
  return () => {
    if (previous) require.cache[resolved] = previous;
    else delete require.cache[resolved];
  };
}

const sends = [];
const restoreEmailService = mockModule('../services/emailService', {
  isEmailConfigured: () => true,
  sendEmail: async (args) => {
    sends.push(args);
    return { id: `em_${sends.length}` };
  }
});

const db = require('../config/database');
const billingEmails = require('../services/billingEmails');

const insertedKeys = new Set();

function stubDb() {
  const original = db.query;
  insertedKeys.clear();
  db.query = async (sql, params = []) => {
    if (sql.includes('FROM usuarios')) {
      return [[{ username: 'ana', email: 'ana@example.com' }]];
    }
    if (sql.includes('FROM user_profiles')) {
      return [[{ language: 'es' }]];
    }
    if (sql.includes('FROM plans')) {
      return [[{ nombre: 'Premium' }]];
    }
    if (sql.startsWith('INSERT INTO email_events')) {
      const key = params[4];
      if (insertedKeys.has(key)) {
        const error = new Error('duplicate');
        error.code = 'ER_DUP_ENTRY';
        throw error;
      }
      insertedKeys.add(key);
      return [{ affectedRows: 1 }];
    }
    if (sql.startsWith('DELETE FROM email_events')) {
      insertedKeys.delete(params[0]);
      return [{}];
    }
    return [[]];
  };
  return () => { db.query = original; };
}

test('decideEmailType mapea las transiciones a correos', () => {
  assert.equal(billingEmails.decideEmailType({ previousStatus: null, status: 'active' }), 'activated');
  assert.equal(billingEmails.decideEmailType({ previousStatus: 'canceled', status: 'active' }), 'activated');
  assert.equal(billingEmails.decideEmailType({ previousStatus: 'active', status: 'active' }), null);
  assert.equal(billingEmails.decideEmailType({ previousStatus: 'active', status: 'past_due' }), 'paymentFailed');
  assert.equal(billingEmails.decideEmailType({ previousStatus: 'active', status: 'canceled' }), 'canceled');
  assert.equal(billingEmails.decideEmailType({ previousStatus: 'active', status: 'active', reason: 'renewal' }), 'renewal');
});

test('handleTransition de alta envía el correo y lo registra', async () => {
  const restore = stubDb();
  sends.length = 0;
  try {
    const result = await billingEmails.handleTransition({
      userId: 7,
      provider: 'stripe',
      providerSubscriptionId: 'sub_1',
      planId: 2,
      previousStatus: null,
      status: 'active',
      currentPeriodEnd: '2027-01-15'
    });
    assert.equal(result.sent, true);
    assert.equal(sends.length, 1);
    assert.equal(sends[0].to, 'ana@example.com');
    assert.match(sends[0].subject, /Premium/);
    assert.equal(insertedKeys.size, 1);
  } finally {
    restore();
  }
});

test('el mismo correo no se envía dos veces (idempotencia)', async () => {
  const restore = stubDb();
  sends.length = 0;
  const transition = {
    userId: 7,
    provider: 'stripe',
    providerSubscriptionId: 'sub_1',
    planId: 2,
    previousStatus: null,
    status: 'active'
  };
  try {
    const first = await billingEmails.handleTransition(transition);
    const second = await billingEmails.handleTransition(transition);
    assert.equal(first.sent, true);
    assert.equal(second.skipped, true);
    assert.equal(second.reason, 'DUPLICATE');
    assert.equal(sends.length, 1);
  } finally {
    restore();
  }
});

test('una transición sin cambio de estado no envía correo', async () => {
  const restore = stubDb();
  sends.length = 0;
  try {
    const result = await billingEmails.handleTransition({
      userId: 7,
      provider: 'stripe',
      providerSubscriptionId: 'sub_1',
      previousStatus: 'active',
      status: 'active'
    });
    assert.equal(result.skipped, true);
    assert.equal(sends.length, 0);
  } finally {
    restore();
  }
});

test('una renovación marcada envía el correo de renovación', async () => {
  const restore = stubDb();
  sends.length = 0;
  try {
    const result = await billingEmails.handleTransition({
      userId: 7,
      provider: 'mercadopago',
      providerSubscriptionId: 'pre_1',
      previousStatus: 'active',
      status: 'active',
      reason: 'renewal',
      currentPeriodEnd: '2027-02-15'
    });
    assert.equal(result.sent, true);
    assert.match(sends[0].subject, /renov/i);
  } finally {
    restore();
  }
});

test.after(() => {
  restoreEmailService();
});
