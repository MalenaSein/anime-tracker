const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const backendDir = path.resolve(__dirname, '..');
const fetchPath = require.resolve('node-fetch', { paths: [backendDir] });

const requests = [];
let fetchHandler = async () => ({ data: [] });

require.cache[fetchPath] = {
  id: fetchPath,
  filename: fetchPath,
  loaded: true,
  exports: async (url, options) => {
    requests.push({ url, options });
    const data = await fetchHandler(url, options);
    return {
      ok: true,
      status: 200,
      json: async () => data
    };
  }
};

const stripeProvider = require('../services/stripeProvider');
const billingProvider = require('../services/billingProvider');
const db = require('../config/database');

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

const STRIPE_ENV = {
  BILLING_ENABLED: 'true',
  BILLING_PROVIDER: 'stripe',
  STRIPE_SECRET_KEY: 'sk_test_123',
  STRIPE_PRICE_PREMIUM: 'price_premium',
  STRIPE_WEBHOOK_SECRET: 'whsec_test',
  PUBLIC_APP_URL: 'https://example.com/ryoiki'
};

// Stub de db.query que responde a las consultas que hace syncSubscription y el
// upsert de la suscripción, capturando los INSERT.
function stubDb({ customerId = 'cus_1', userExists = true } = {}) {
  const queries = [];
  const original = db.query;
  db.query = async (sql, params) => {
    queries.push({ sql, params });
    if (sql.includes('provider_customer_id') && sql.includes('user_id')) {
      return [customerId ? [{ provider_customer_id: customerId }] : []];
    }
    if (sql.includes('provider_subscription_id')) {
      return [[]];
    }
    if (sql.includes('SELECT id FROM usuarios')) {
      return [userExists ? [{ id: 7 }] : []];
    }
    if (sql.includes('FROM plans')) {
      return [[{ id: 1 }]];
    }
    if (sql.includes('INSERT INTO subscriptions')) {
      return [{ insertId: 1 }];
    }
    return [[]];
  };
  return { queries, restore: () => { db.query = original; } };
}

function subscriptionResponse(overrides = {}) {
  return {
    id: 'sub_1',
    status: 'active',
    customer: 'cus_1',
    current_period_end: Math.floor(Date.now() / 1000) + 86400,
    metadata: { user_id: '7' },
    ...overrides
  };
}

test('syncSubscription ignora userId inválido sin tocar la base', async () => {
  const restoreEnv = withEnv(STRIPE_ENV);
  const { queries, restore } = stubDb();
  try {
    const result = await stripeProvider.syncSubscription(0);
    assert.deepEqual(result, { synced: false, status: null });
    assert.equal(queries.length, 0);
  } finally {
    restore();
    restoreEnv();
  }
});

test('syncSubscription devuelve synced=false si no hay cliente de Stripe', async () => {
  const restoreEnv = withEnv(STRIPE_ENV);
  const { restore } = stubDb({ customerId: null });
  try {
    const result = await stripeProvider.syncSubscription(7);
    assert.deepEqual(result, { synced: false, status: null });
  } finally {
    restore();
    restoreEnv();
  }
});

test('syncSubscription activa y reconcilia la suscripción activa', async () => {
  requests.length = 0;
  fetchHandler = async () => ({ data: [subscriptionResponse()] });
  const restoreEnv = withEnv(STRIPE_ENV);
  const { queries, restore } = stubDb();
  try {
    const result = await stripeProvider.syncSubscription(7);
    assert.deepEqual(result, { synced: true, status: 'active' });
    assert.equal(requests.length, 1);
    assert.match(requests[0].url, /\/subscriptions\?.*customer=cus_1/);
    assert.equal(requests[0].options.method, 'GET');
    const insert = queries.find((q) => q.sql.includes('INSERT INTO subscriptions'));
    assert.ok(insert, 'debía hacer upsert de la suscripción');
    assert.match(insert.sql, /ON DUPLICATE KEY UPDATE/);
  } finally {
    restore();
    restoreEnv();
  }
});

test('syncSubscription no activa si Stripe reporta la suscripción cancelada', async () => {
  requests.length = 0;
  fetchHandler = async () => ({ data: [subscriptionResponse({ status: 'canceled' })] });
  const restoreEnv = withEnv(STRIPE_ENV);
  const { queries, restore } = stubDb();
  try {
    const result = await stripeProvider.syncSubscription(7);
    assert.deepEqual(result, { synced: false, status: 'canceled' });
    assert.equal(queries.some((q) => q.sql.includes('INSERT INTO subscriptions')), false);
  } finally {
    restore();
    restoreEnv();
  }
});

test('syncSubscription reconcilia una suscripción en trialing', async () => {
  requests.length = 0;
  fetchHandler = async () => ({ data: [subscriptionResponse({ status: 'trialing' })] });
  const restoreEnv = withEnv(STRIPE_ENV);
  const { restore } = stubDb();
  try {
    const result = await stripeProvider.syncSubscription(7);
    assert.deepEqual(result, { synced: true, status: 'trialing' });
  } finally {
    restore();
    restoreEnv();
  }
});

test('billingProvider delega el sync de Stripe con proveedor explícito', async () => {
  requests.length = 0;
  fetchHandler = async () => ({ data: [subscriptionResponse()] });
  const restoreEnv = withEnv(STRIPE_ENV);
  const { restore } = stubDb();
  try {
    const result = await billingProvider.syncSubscription(7, { provider: 'stripe' });
    assert.deepEqual(result, { synced: true, status: 'active' });
  } finally {
    restore();
    restoreEnv();
  }
});

test('billingProvider sin proveedor reconcilia todos los configurados', async () => {
  requests.length = 0;
  fetchHandler = async () => ({ data: [subscriptionResponse()] });
  const restoreEnv = withEnv(STRIPE_ENV);
  const { restore } = stubDb();
  try {
    const result = await billingProvider.syncSubscription(7);
    assert.deepEqual(result, { synced: true, status: 'active' });
  } finally {
    restore();
    restoreEnv();
  }
});

function fakeConnection(existingRow) {
  return {
    async query(sql) {
      if (sql.includes('SELECT id, user_id, status FROM subscriptions')) {
        return [existingRow ? [existingRow] : []];
      }
      if (sql.includes('SELECT id FROM usuarios')) return [[{ id: 7 }]];
      if (sql.includes('FROM plans')) return [[{ id: 2 }]];
      if (sql.includes('INSERT INTO subscriptions')) return [{ insertId: 1 }];
      return [[]];
    }
  };
}

test('upsertSubscription devuelve la transición con el estado previo', async () => {
  const restoreEnv = withEnv(STRIPE_ENV);
  try {
    const transition = await stripeProvider.upsertSubscription(
      fakeConnection({ id: 1, user_id: 7, status: 'past_due' }),
      subscriptionResponse(),
      '7'
    );
    assert.equal(transition.userId, 7);
    assert.equal(transition.provider, 'stripe');
    assert.equal(transition.providerSubscriptionId, 'sub_1');
    assert.equal(transition.previousStatus, 'past_due');
    assert.equal(transition.status, 'active');
    assert.ok(transition.currentPeriodEnd instanceof Date);
  } finally {
    restoreEnv();
  }
});

test('upsertSubscription de una suscripción nueva no tiene estado previo', async () => {
  const restoreEnv = withEnv(STRIPE_ENV);
  try {
    const transition = await stripeProvider.upsertSubscription(
      fakeConnection(null),
      subscriptionResponse(),
      '7'
    );
    assert.equal(transition.previousStatus, null);
    assert.equal(transition.status, 'active');
  } finally {
    restoreEnv();
  }
});
