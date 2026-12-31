const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const path = require('node:path');

const backendDir = path.resolve(__dirname, '..');
const fetchPath = require.resolve('node-fetch', { paths: [backendDir] });
const requests = [];
const preapprovalResponse = {
  id: 'pre_1',
  status: 'authorized',
  external_reference: '7',
  payer_id: 555,
  auto_recurring: {
    frequency: 1,
    frequency_type: 'months',
    transaction_amount: '49.99',
    currency_id: 'ARS'
  }
};
let fetchHandler = async () => preapprovalResponse;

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

const mercadoPagoProvider = require('../services/mercadoPagoProvider');
const billingProvider = require('../services/billingProvider');
const db = require('../config/database');

function signMercadoPago({ dataId, requestId, secret, ts }) {
  const manifest = `id:${dataId};request-id:${requestId};ts:${ts};`;
  const signature = crypto.createHmac('sha256', secret).update(manifest).digest('hex');
  return `ts=${ts},v1=${signature}`;
}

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

test('handleWebhook de Mercado Pago consulta el preapproval y activa Premium', async () => {
  requests.length = 0;
  fetchHandler = async () => preapprovalResponse;
  const restoreEnv = withEnv({
    BILLING_ENABLED: 'true',
    BILLING_PROVIDER: 'mercadopago',
    MERCADOPAGO_ACCESS_TOKEN: 'TEST-token',
    MERCADOPAGO_WEBHOOK_SECRET: 'mp_secret'
  });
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
      if (sql.includes('FROM subscriptions') && sql.includes("provider = 'mercadopago'")) return [[]];
      if (sql.includes('FROM usuarios')) return [[{ id: 7 }]];
      if (sql.includes('FROM plans') && sql.includes("code = 'premium'")) return [[{ id: 2, precio_centavos: 4999, moneda: 'ARS' }]];
      if (sql.startsWith('INSERT INTO subscriptions')) return [{ insertId: 5 }];
      throw new Error(`Query no esperada: ${sql}`);
    }
  };
  db.getConnection = async () => connection;

  try {
    const dataId = 'pre_1';
    const requestId = 'req_1';
    const ts = Math.floor(Date.now() / 1000);
    const result = await mercadoPagoProvider.handleWebhook({
      query: { 'data.id': dataId, type: 'subscription_preapproval' },
      headers: {
        'x-signature': signMercadoPago({ dataId, requestId, secret: 'mp_secret', ts }),
        'x-request-id': requestId
      },
      body: { id: 99, action: 'updated', type: 'subscription_preapproval', data: { id: dataId } }
    });

    assert.equal(result.received, true);
    assert.equal(result.duplicate, false);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].url, 'https://api.mercadopago.com/preapproval/pre_1');
    assert.equal(requests[0].options.headers.Authorization, 'Bearer TEST-token');

    const insertSub = queries.find(({ sql }) => sql.startsWith('INSERT INTO subscriptions'));
    assert.ok(insertSub, 'Debió insertar la suscripción');
    assert.deepEqual(insertSub.params, [7, 2, 'active', 'pre_1', '555', null]);
  } finally {
    db.getConnection = originalGetConnection;
    restoreEnv();
  }
});

test('createCheckoutSession de Mercado Pago crea preapproval pendiente y quita activation del init_point', async () => {
  requests.length = 0;
  fetchHandler = async () => ({
    id: 'pre_pending_1',
    init_point: 'https://www.mercadopago.com.ar/subscriptions/checkout?preapproval_id=pre_pending_1&activation=true'
  });
  const restoreEnv = withEnv({
    BILLING_ENABLED: 'true',
    BILLING_PROVIDER: 'mercadopago',
    MERCADOPAGO_ACCESS_TOKEN: 'APP_USR-token',
    MERCADOPAGO_WEBHOOK_SECRET: 'mp_secret',
    PUBLIC_APP_URL: 'https://ryoiki.com.ar/',
    PREMIUM_PRICE_CENTAVOS: '4999',
    PREMIUM_CURRENCY: 'ARS'
  });
  const originalQuery = db.query;
  const queries = [];
  db.query = async (sql, params) => {
    queries.push({ sql, params });
    if (sql.includes('FROM plans')) return [[{ precio_centavos: 4999, moneda: 'ARS' }]];
    throw new Error(`Query no esperada: ${sql}`);
  };

  try {
    const session = await billingProvider.createCheckoutSession(7, { email: 'ana@example.com' });
    assert.equal(session.id, 'pre_pending_1');
    assert.equal(
      session.url,
      'https://www.mercadopago.com.ar/subscriptions/checkout?preapproval_id=pre_pending_1'
    );
    assert.equal(requests.length, 1);
    assert.equal(requests[0].url, 'https://api.mercadopago.com/preapproval');
    assert.equal(requests[0].options.method, 'POST');
    const payload = JSON.parse(requests[0].options.body);
    assert.equal(payload.status, 'pending');
    assert.equal(payload.external_reference, '7');
    assert.equal(payload.payer_email, 'ana@example.com');
    assert.equal(payload.back_url, 'https://ryoiki.com.ar/?billing=success');
    assert.deepEqual(payload.auto_recurring, {
      frequency: 1,
      frequency_type: 'months',
      transaction_amount: 49.99,
      currency_id: 'ARS'
    });
    assert.ok(queries.some(({ sql }) => sql.includes('FROM plans')));
  } finally {
    db.query = originalQuery;
    restoreEnv();
  }
});

test('createPortalSession de Mercado Pago cancela el preapproval activo', async () => {
  requests.length = 0;
  fetchHandler = async () => ({ id: 'pre_1', status: 'cancelled' });
  const restoreEnv = withEnv({
    BILLING_ENABLED: 'true',
    BILLING_PROVIDER: 'mercadopago',
    MERCADOPAGO_ACCESS_TOKEN: 'APP_USR-token',
    MERCADOPAGO_WEBHOOK_SECRET: 'mp_secret'
  });
  const originalQuery = db.query;
  const queries = [];
  db.query = async (sql, params) => {
    queries.push({ sql, params });
    if (sql.includes('FROM subscriptions')) return [[{ id: 3, provider_subscription_id: 'pre_1' }]];
    if (sql.startsWith('UPDATE subscriptions')) return [{}];
    throw new Error(`Query no esperada: ${sql}`);
  };

  try {
    const result = await billingProvider.createPortalSession(7);
    assert.equal(result.cancelled, true);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].url, 'https://api.mercadopago.com/preapproval/pre_1');
    assert.equal(requests[0].options.method, 'PUT');
    assert.deepEqual(JSON.parse(requests[0].options.body), { status: 'cancelled' });
    assert.ok(queries.some(({ sql }) => sql.startsWith('UPDATE subscriptions')));
  } finally {
    db.query = originalQuery;
    restoreEnv();
  }
});

test('handleWebhook de Mercado Pago ignora external_reference inexistente sin insertar', async () => {
  requests.length = 0;
  fetchHandler = async () => ({ ...preapprovalResponse, external_reference: '999' });
  const restoreEnv = withEnv({
    BILLING_ENABLED: 'true',
    BILLING_PROVIDER: 'mercadopago',
    MERCADOPAGO_ACCESS_TOKEN: 'TEST-token',
    MERCADOPAGO_WEBHOOK_SECRET: 'mp_secret'
  });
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
      if (sql.includes('FROM subscriptions') && sql.includes("provider = 'mercadopago'")) return [[]];
      if (sql.includes('FROM usuarios')) return [[]];
      throw new Error(`Query no esperada: ${sql}`);
    }
  };
  db.getConnection = async () => connection;

  try {
    const dataId = 'pre_1';
    const requestId = 'req_1';
    const ts = Math.floor(Date.now() / 1000);
    const result = await mercadoPagoProvider.handleWebhook({
      query: { 'data.id': dataId, type: 'subscription_preapproval' },
      headers: {
        'x-signature': signMercadoPago({ dataId, requestId, secret: 'mp_secret', ts }),
        'x-request-id': requestId
      },
      body: { id: 99, action: 'updated', type: 'subscription_preapproval', data: { id: dataId } }
    });

    assert.equal(result.received, true);
    assert.equal(result.duplicate, false);
    assert.ok(!queries.some(({ sql }) => sql.startsWith('INSERT INTO subscriptions')));
  } finally {
    db.getConnection = originalGetConnection;
    restoreEnv();
  }
});

test('handleWebhook de Mercado Pago registra un pago único sin suscripción asociada', async () => {
  requests.length = 0;
  fetchHandler = async () => ({ id: 'pay_1', status: 'approved' });
  const restoreEnv = withEnv({
    BILLING_ENABLED: 'true',
    BILLING_PROVIDER: 'mercadopago',
    MERCADOPAGO_ACCESS_TOKEN: 'TEST-token',
    MERCADOPAGO_WEBHOOK_SECRET: 'mp_secret'
  });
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
      throw new Error(`Query no esperada: ${sql}`);
    }
  };
  db.getConnection = async () => connection;

  try {
    const dataId = 'pay_1';
    const requestId = 'req_1';
    const ts = Math.floor(Date.now() / 1000);
    const result = await mercadoPagoProvider.handleWebhook({
      query: { 'data.id': dataId, type: 'payment' },
      headers: {
        'x-signature': signMercadoPago({ dataId, requestId, secret: 'mp_secret', ts }),
        'x-request-id': requestId
      },
      body: { id: 5, action: 'payment.created', type: 'payment', data: { id: dataId } }
    });

    assert.equal(result.received, true);
    assert.equal(requests.length, 1, 'Debe consultar el pago notificado');
    assert.equal(requests[0].url, 'https://api.mercadopago.com/v1/payments/pay_1');
    assert.ok(!queries.some(({ sql }) => sql.startsWith('INSERT INTO subscriptions')));
  } finally {
    db.getConnection = originalGetConnection;
    restoreEnv();
  }
});

test('handleWebhook de Mercado Pago activa Premium desde un evento payment con preapproval_id', async () => {
  requests.length = 0;
  fetchHandler = async (url) => {
    if (url.endsWith('/v1/payments/pay_1')) {
      return { id: 'pay_1', status: 'approved', preapproval_id: 'pre_1' };
    }
    if (url.endsWith('/preapproval/pre_1')) return preapprovalResponse;
    throw new Error(`URL no esperada: ${url}`);
  };
  const restoreEnv = withEnv({
    BILLING_ENABLED: 'true',
    BILLING_PROVIDER: 'mercadopago',
    MERCADOPAGO_ACCESS_TOKEN: 'TEST-token',
    MERCADOPAGO_WEBHOOK_SECRET: 'mp_secret'
  });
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
      if (sql.includes('FROM subscriptions') && sql.includes("provider = 'mercadopago'")) return [[]];
      if (sql.includes('FROM usuarios')) return [[{ id: 7 }]];
      if (sql.includes('FROM plans') && sql.includes("code = 'premium'")) return [[{ id: 2, precio_centavos: 4999, moneda: 'ARS' }]];
      if (sql.startsWith('INSERT INTO subscriptions')) return [{ insertId: 5 }];
      throw new Error(`Query no esperada: ${sql}`);
    }
  };
  db.getConnection = async () => connection;

  try {
    const dataId = 'pay_1';
    const requestId = 'req_1';
    const ts = Math.floor(Date.now() / 1000);
    const result = await mercadoPagoProvider.handleWebhook({
      query: { 'data.id': dataId, type: 'payment' },
      headers: {
        'x-signature': signMercadoPago({ dataId, requestId, secret: 'mp_secret', ts }),
        'x-request-id': requestId
      },
      body: { id: 5, action: 'payment.updated', type: 'payment', data: { id: dataId } }
    });

    assert.equal(result.received, true);
    assert.equal(result.duplicate, false);
    assert.equal(requests.length, 2);
    assert.equal(requests[0].url, 'https://api.mercadopago.com/v1/payments/pay_1');
    assert.equal(requests[1].url, 'https://api.mercadopago.com/preapproval/pre_1');

    const insertSub = queries.find(({ sql }) => sql.startsWith('INSERT INTO subscriptions'));
    assert.ok(insertSub, 'Debió activar la suscripción desde el pago');
    assert.deepEqual(insertSub.params, [7, 2, 'active', 'pre_1', '555', null]);
  } finally {
    db.getConnection = originalGetConnection;
    restoreEnv();
  }
});

test('handleWebhook de Mercado Pago resuelve la suscripción por external_reference si el pago no trae preapproval_id', async () => {
  requests.length = 0;
  fetchHandler = async (url) => {
    if (url.endsWith('/v1/payments/pay_2')) {
      return { id: 'pay_2', status: 'approved', external_reference: '7' };
    }
    if (url.includes('/preapproval/search')) {
      return { results: [{ id: 'pre_2', status: 'authorized' }] };
    }
    if (url.endsWith('/preapproval/pre_2')) return { ...preapprovalResponse, id: 'pre_2' };
    throw new Error(`URL no esperada: ${url}`);
  };
  const restoreEnv = withEnv({
    BILLING_ENABLED: 'true',
    BILLING_PROVIDER: 'mercadopago',
    MERCADOPAGO_ACCESS_TOKEN: 'TEST-token',
    MERCADOPAGO_WEBHOOK_SECRET: 'mp_secret'
  });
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
      if (sql.includes('FROM subscriptions') && sql.includes("provider = 'mercadopago'")) return [[]];
      if (sql.includes('FROM usuarios')) return [[{ id: 7 }]];
      if (sql.includes('FROM plans') && sql.includes("code = 'premium'")) return [[{ id: 2, precio_centavos: 4999, moneda: 'ARS' }]];
      if (sql.startsWith('INSERT INTO subscriptions')) return [{ insertId: 5 }];
      throw new Error(`Query no esperada: ${sql}`);
    }
  };
  db.getConnection = async () => connection;

  try {
    const dataId = 'pay_2';
    const requestId = 'req_1';
    const ts = Math.floor(Date.now() / 1000);
    const result = await mercadoPagoProvider.handleWebhook({
      query: { 'data.id': dataId, type: 'payment' },
      headers: {
        'x-signature': signMercadoPago({ dataId, requestId, secret: 'mp_secret', ts }),
        'x-request-id': requestId
      },
      body: { id: 6, action: 'payment.updated', type: 'payment', data: { id: dataId } }
    });

    assert.equal(result.received, true);
    assert.ok(requests.some(({ url }) => url.includes('/preapproval/search?external_reference=7')));
    const insertSub = queries.find(({ sql }) => sql.startsWith('INSERT INTO subscriptions'));
    assert.ok(insertSub, 'Debió activar la suscripción por external_reference');
    assert.equal(insertSub.params[3], 'pre_2');
  } finally {
    db.getConnection = originalGetConnection;
    restoreEnv();
  }
});

test('syncSubscription de Mercado Pago reconcilia una suscripción autorizada', async () => {
  requests.length = 0;
  fetchHandler = async (url) => {
    if (url.includes('/preapproval/search')) {
      return { results: [{ id: 'pre_1', status: 'authorized' }] };
    }
    return preapprovalResponse;
  };
  const restoreEnv = withEnv({
    BILLING_ENABLED: 'true',
    MERCADOPAGO_ACCESS_TOKEN: 'TEST-token',
    MERCADOPAGO_WEBHOOK_SECRET: 'mp_secret'
  });

  const originalQuery = db.query;
  const queries = [];
  db.query = async (sql, params) => {
    queries.push({ sql, params });
    if (sql.includes('FROM subscriptions') && sql.includes("provider = 'mercadopago'")) return [[]];
    if (sql.includes('FROM usuarios')) return [[{ id: 7 }]];
    if (sql.includes('FROM plans') && sql.includes("code = 'premium'")) return [[{ id: 2, precio_centavos: 4999, moneda: 'ARS' }]];
    if (sql.startsWith('INSERT INTO subscriptions')) return [{ insertId: 5 }];
    throw new Error(`Query no esperada: ${sql}`);
  };

  try {
    const result = await mercadoPagoProvider.syncSubscription(7);

    assert.equal(result.synced, true);
    assert.equal(result.status, 'active');
    assert.ok(requests.some(({ url }) => url.includes('/preapproval/search?external_reference=7')));
    const insertSub = queries.find(({ sql }) => sql.startsWith('INSERT INTO subscriptions'));
    assert.ok(insertSub, 'Debió reconciliar la suscripción');
    assert.deepEqual(insertSub.params, [7, 2, 'active', 'pre_1', '555', null]);
  } finally {
    db.query = originalQuery;
    restoreEnv();
  }
});

function fakeConnection(existingRow) {
  return {
    async query(sql) {
      if (sql.includes('FROM subscriptions') && sql.includes("provider = 'mercadopago'")) {
        return [existingRow ? [existingRow] : []];
      }
      if (sql.includes('FROM usuarios')) return [[{ id: 7 }]];
      if (sql.includes('FROM plans') && sql.includes("code = 'premium'")) {
        return [[{ id: 2, precio_centavos: 4999, moneda: 'ARS' }]];
      }
      if (sql.startsWith('INSERT INTO subscriptions')) return [{ insertId: 5 }];
      return [[]];
    }
  };
}

test('upsertSubscription de Mercado Pago devuelve la transición con estado previo', async () => {
  const transition = await mercadoPagoProvider.upsertSubscription(
    fakeConnection({ id: 1, user_id: 7, status: 'active' }),
    preapprovalResponse
  );
  assert.equal(transition.userId, 7);
  assert.equal(transition.provider, 'mercadopago');
  assert.equal(transition.providerSubscriptionId, 'pre_1');
  assert.equal(transition.previousStatus, 'active');
  assert.equal(transition.status, 'active');
});

test('upsertSubscription de Mercado Pago de una suscripción nueva no tiene estado previo', async () => {
  const transition = await mercadoPagoProvider.upsertSubscription(
    fakeConnection(null),
    preapprovalResponse
  );
  assert.equal(transition.previousStatus, null);
  assert.equal(transition.status, 'active');
});
