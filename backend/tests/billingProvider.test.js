const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const db = require('../config/database');
const billingProvider = require('../services/billingProvider');

function withEnv(values) {
  const previous = {};
  for (const [key, value] of Object.entries(values)) {
    previous[key] = process.env[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  return () => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
}

function signStripe(rawBody, secret, timestamp = Math.floor(Date.now() / 1000)) {
  const signature = crypto.createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex');
  return `t=${timestamp},v1=${signature}`;
}

const STRIPE_ENV = {
  BILLING_ENABLED: 'true',
  BILLING_PROVIDER: 'stripe',
  STRIPE_SECRET_KEY: 'sk_test_123',
  STRIPE_PRICE_PREMIUM: 'price_premium',
  STRIPE_WEBHOOK_SECRET: 'whsec_test',
  PUBLIC_APP_URL: 'https://example.com/anime-tracker'
};

test('verifyStripeSignature valida firma y rechaza manipulación', () => {
  const secret = 'whsec_test';
  const raw = JSON.stringify({ id: 'evt_1', type: 'test' });
  const header = signStripe(raw, secret);
  assert.equal(billingProvider.verifyStripeSignature(raw, header, secret), true);
  assert.equal(billingProvider.verifyStripeSignature(`${raw} `, header, secret), false);
  assert.equal(billingProvider.verifyStripeSignature(raw, header, 'whsec_other'), false);
  assert.equal(billingProvider.verifyStripeSignature(raw, 'invalid', secret), false);
});

test('verifyStripeSignature rechaza firmas vencidas', () => {
  const secret = 'whsec_test';
  const raw = '{"id":"evt_1"}';
  const oldTimestamp = Math.floor(Date.now() / 1000) - 600;
  const header = signStripe(raw, secret, oldTimestamp);
  assert.equal(billingProvider.verifyStripeSignature(raw, header, secret), false);
});

test('mapStripeStatus traduce estados de Stripe a estados internos', () => {
  assert.equal(billingProvider.mapStripeStatus('active'), 'active');
  assert.equal(billingProvider.mapStripeStatus('trialing'), 'trialing');
  assert.equal(billingProvider.mapStripeStatus('canceled'), 'canceled');
  assert.equal(billingProvider.mapStripeStatus('incomplete_expired'), 'canceled');
  assert.equal(billingProvider.mapStripeStatus('past_due'), 'past_due');
  assert.equal(billingProvider.mapStripeStatus('incomplete'), 'past_due');
});

test('createCheckoutSession responde 503 si faltan credenciales de Stripe', async () => {
  const restoreEnv = withEnv({
    BILLING_ENABLED: 'true',
    BILLING_PROVIDER: 'stripe',
    STRIPE_SECRET_KEY: undefined,
    STRIPE_PRICE_PREMIUM: undefined,
    STRIPE_WEBHOOK_SECRET: undefined
  });
  try {
    await assert.rejects(
      () => billingProvider.createCheckoutSession(1, { email: 'ana@example.com' }),
      (error) => error.statusCode === 503 && error.code === 'BILLING_NOT_CONFIGURED'
    );
  } finally {
    restoreEnv();
  }
});

test('handleWebhook rechaza una firma inválida antes de tocar la DB', async () => {
  const restoreEnv = withEnv(STRIPE_ENV);
  try {
    await assert.rejects(
      () => billingProvider.handleWebhook({
        rawBody: Buffer.from('{"id":"evt_1"}'),
        headers: { 'stripe-signature': 't=1,v1=invalid' }
      }),
      (error) => error.statusCode === 400 && error.code === 'INVALID_SIGNATURE'
    );
  } finally {
    restoreEnv();
  }
});

test('handleWebhook registra evento y activa la suscripción Premium', async () => {
  const restoreEnv = withEnv(STRIPE_ENV);
  const originalGetConnection = db.getConnection;
  const queries = [];
  const connection = {
    async beginTransaction() {},
    async commit() {},
    async rollback() {},
    release() {},
    async query(sql, params) {
      queries.push({ sql, params });
      if (sql.includes('SELECT id FROM billing_events')) return [[]];
      if (sql.startsWith('INSERT INTO billing_events')) return [{}];
      if (sql.includes('FROM subscriptions') && sql.includes('provider_subscription_id')) return [[]];
      if (sql.includes('FROM usuarios')) return [[{ id: 7 }]];
      if (sql.includes("SELECT id FROM plans WHERE code = 'premium'")) return [[{ id: 2 }]];
      if (sql.startsWith('INSERT INTO subscriptions')) return [{ insertId: 5 }];
      throw new Error(`Query no esperada: ${sql}`);
    }
  };
  db.getConnection = async () => connection;

  try {
    const event = {
      id: 'evt_sub_1',
      type: 'customer.subscription.updated',
      data: {
        object: {
          id: 'sub_123',
          customer: 'cus_123',
          status: 'active',
          current_period_end: 1893456000,
          metadata: { user_id: '7' }
        }
      }
    };
    const raw = JSON.stringify(event);
    const result = await billingProvider.handleWebhook({
      rawBody: Buffer.from(raw),
      headers: { 'stripe-signature': signStripe(raw, STRIPE_ENV.STRIPE_WEBHOOK_SECRET) }
    });

    assert.equal(result.received, true);
    assert.equal(result.duplicate, false);

    const insertSub = queries.find(({ sql }) => sql.startsWith('INSERT INTO subscriptions'));
    assert.ok(insertSub, 'Debió insertar la suscripción');
    assert.equal(insertSub.params[0], 7);
    assert.equal(insertSub.params[1], 2);
    assert.equal(insertSub.params[2], 'active');
    assert.equal(insertSub.params[3], 'sub_123');
    assert.equal(insertSub.params[4], 'cus_123');
  } finally {
    db.getConnection = originalGetConnection;
    restoreEnv();
  }
});

test('handleWebhook de Stripe ignora un usuario inexistente sin insertar', async () => {
  const restoreEnv = withEnv(STRIPE_ENV);
  const originalGetConnection = db.getConnection;
  const queries = [];
  const connection = {
    async beginTransaction() {},
    async commit() {},
    async rollback() {},
    release() {},
    async query(sql, params) {
      queries.push({ sql, params });
      if (sql.includes('SELECT id FROM billing_events')) return [[]];
      if (sql.startsWith('INSERT INTO billing_events')) return [{}];
      if (sql.includes('FROM subscriptions') && sql.includes('provider_subscription_id')) return [[]];
      if (sql.includes('FROM usuarios')) return [[]];
      throw new Error(`Query no esperada: ${sql}`);
    }
  };
  db.getConnection = async () => connection;

  try {
    const event = {
      id: 'evt_sub_missing',
      type: 'customer.subscription.updated',
      data: {
        object: {
          id: 'sub_missing',
          customer: 'cus_missing',
          status: 'active',
          current_period_end: 1893456000,
          metadata: { user_id: '404' }
        }
      }
    };
    const raw = JSON.stringify(event);
    const result = await billingProvider.handleWebhook({
      rawBody: Buffer.from(raw),
      headers: { 'stripe-signature': signStripe(raw, STRIPE_ENV.STRIPE_WEBHOOK_SECRET) }
    });

    assert.equal(result.received, true);
    assert.ok(!queries.some(({ sql }) => sql.startsWith('INSERT INTO subscriptions')));
  } finally {
    db.getConnection = originalGetConnection;
    restoreEnv();
  }
});

const BOTH_ENV = {
  BILLING_ENABLED: 'true',
  BILLING_PROVIDER: 'mercadopago',
  MERCADOPAGO_ACCESS_TOKEN: 'APP_USR-token',
  MERCADOPAGO_WEBHOOK_SECRET: 'mp_secret',
  STRIPE_SECRET_KEY: 'sk_live_123',
  STRIPE_PRICE_PREMIUM: 'price_premium',
  STRIPE_WEBHOOK_SECRET: 'whsec_test'
};

test('getAvailableProviders lista todos los proveedores configurados', () => {
  const restoreEnv = withEnv(BOTH_ENV);
  try {
    const names = billingProvider.getAvailableProviders().map((p) => p.name).sort();
    assert.deepEqual(names, ['mercadopago', 'stripe']);

    const defaultProvider = billingProvider.getAvailableProviders().find((p) => p.default);
    assert.equal(defaultProvider.name, 'mercadopago');
  } finally {
    restoreEnv();
  }
});

test('getAvailableProviders incluye solo los que tienen credenciales', () => {
  const restoreEnv = withEnv({
    ...BOTH_ENV,
    STRIPE_SECRET_KEY: undefined,
    STRIPE_PRICE_PREMIUM: undefined,
    STRIPE_WEBHOOK_SECRET: undefined
  });
  try {
    assert.deepEqual(billingProvider.getAvailableProviders().map((p) => p.name), ['mercadopago']);
  } finally {
    restoreEnv();
  }
});

test('resolveProvider rechaza un proveedor no configurado o desconocido', () => {
  const restoreEnv = withEnv({
    ...BOTH_ENV,
    STRIPE_SECRET_KEY: undefined,
    STRIPE_PRICE_PREMIUM: undefined,
    STRIPE_WEBHOOK_SECRET: undefined
  });
  try {
    assert.throws(
      () => billingProvider.resolveProvider('stripe'),
      (error) => error.code === 'BILLING_PROVIDER_UNAVAILABLE'
    );
    assert.throws(
      () => billingProvider.resolveProvider('paypal'),
      (error) => error.code === 'BILLING_PROVIDER_UNSUPPORTED'
    );
    assert.equal(billingProvider.resolveProvider('mercadopago').provider, 'mercadopago');
  } finally {
    restoreEnv();
  }
});
