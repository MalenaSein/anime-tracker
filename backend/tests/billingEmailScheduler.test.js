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

const reminders = [];
const restoreEmailService = mockModule('../services/emailService', {
  isEmailConfigured: () => true,
  sendEmail: async () => ({ id: 'em_x' })
});
const restoreBillingEmails = mockModule('../services/billingEmails', {
  sendRenewalReminder: async (userId, options) => {
    reminders.push({ userId, options });
    return { sent: true };
  }
});

const db = require('../config/database');
const { runBillingReminders, RENEWAL_REMINDER_DAYS } = require('../jobs/billingEmailScheduler');

test('runBillingReminders envía recordatorios a las suscripciones por vencer', async () => {
  const original = db.query;
  let capturedSql = null;
  db.query = async (sql) => {
    capturedSql = sql;
    return [[
      { user_id: 7, provider: 'stripe', provider_subscription_id: 'sub_1', plan_id: 2, current_period_end: '2027-01-15' }
    ]];
  };

  reminders.length = 0;
  try {
    const result = await runBillingReminders();
    assert.equal(result.candidates, 1);
    assert.equal(result.sent, 1);
    assert.equal(reminders.length, 1);
    assert.equal(reminders[0].userId, 7);
    assert.equal(reminders[0].options.providerSubscriptionId, 'sub_1');
    assert.match(capturedSql, /FROM subscriptions/);
    assert.match(capturedSql, /status IN \('active', 'trialing'\)/);
  } finally {
    db.query = original;
  }
});

test('RENEWAL_REMINDER_DAYS tiene un valor por defecto válido', () => {
  assert.ok(Number.isInteger(RENEWAL_REMINDER_DAYS));
  assert.ok(RENEWAL_REMINDER_DAYS >= 1);
});

test.after(() => {
  restoreBillingEmails();
  restoreEmailService();
});
