const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const db = require('../config/database');
const billingProvider = require('../services/billingProvider');
const mercadoPagoProvider = require('../services/mercadoPagoProvider');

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

function signMercadoPago({ dataId, requestId, secret, ts }) {
  const parts = [`id:${dataId}`];
  if (requestId) parts.push(`request-id:${requestId}`);
  parts.push(`ts:${ts}`);
  const manifest = `${parts.join(';')};`;
  const signature = crypto.createHmac('sha256', secret).update(manifest).digest('hex');
  return `ts=${ts},v1=${signature}`;
}

const MP_ENV = {
  BILLING_ENABLED: 'true',
  BILLING_PROVIDER: 'mercadopago',
  MERCADOPAGO_ACCESS_TOKEN: 'TEST-access-token',
  MERCADOPAGO_WEBHOOK_SECRET: 'mp_webhook_secret'
};

test('verifyMercadoPagoSignature valida firma, request-id opcional y rechaza manipulación', () => {
  const now = Math.floor(Date.now() / 1000);
  const dataId = 'preapproval_123';
  const requestId = 'req-123';
  const secret = 'mp_webhook_secret';
  const header = signMercadoPago({ dataId, requestId, secret, ts: now });

  assert.equal(mercadoPagoProvider.verifyMercadoPagoSignature({
    xSignature: header,
    xRequestId: requestId,
    dataId,
    secret
  }), true);

  const withoutRequestId = signMercadoPago({ dataId, secret, ts: now });
  assert.equal(mercadoPagoProvider.verifyMercadoPagoSignature({
    xSignature: withoutRequestId,
    dataId,
    secret
  }), true);

  assert.equal(mercadoPagoProvider.verifyMercadoPagoSignature({
    xSignature: header,
    xRequestId: 'req-otro',
    dataId,
    secret
  }), false);
  assert.equal(mercadoPagoProvider.verifyMercadoPagoSignature({
    xSignature: header,
    xRequestId: requestId,
    dataId: 'otro',
    secret
  }), false);
  assert.equal(mercadoPagoProvider.verifyMercadoPagoSignature({
    xSignature: header,
    xRequestId: requestId,
    dataId,
    secret: 'otro-secreto'
  }), false);
  assert.equal(mercadoPagoProvider.verifyMercadoPagoSignature({
    xSignature: 'invalid',
    xRequestId: requestId,
    dataId,
    secret
  }), false);
});

test('verifyMercadoPagoSignature rechaza firmas vencidas', () => {
  const oldTimestamp = Math.floor(Date.now() / 1000) - 600;
  const header = signMercadoPago({
    dataId: 'preapproval_123',
    requestId: 'req-123',
    secret: 'mp_webhook_secret',
    ts: oldTimestamp
  });
  assert.equal(mercadoPagoProvider.verifyMercadoPagoSignature({
    xSignature: header,
    xRequestId: 'req-123',
    dataId: 'preapproval_123',
    secret: 'mp_webhook_secret'
  }), false);
});

test('mapMercadoPagoStatus traduce estados de Mercado Pago a estados internos', () => {
  assert.equal(billingProvider.mapMercadoPagoStatus('authorized'), 'active');
  assert.equal(billingProvider.mapMercadoPagoStatus('pending'), 'past_due');
  assert.equal(billingProvider.mapMercadoPagoStatus('paused'), 'past_due');
  assert.equal(billingProvider.mapMercadoPagoStatus('cancelled'), 'canceled');
  assert.equal(billingProvider.mapMercadoPagoStatus('canceled'), 'canceled');
});

test('normalizeMercadoPagoCheckoutUrl quita activation=true del init_point', () => {
  assert.equal(
    billingProvider.normalizeMercadoPagoCheckoutUrl('https://www.mercadopago.com.ar/subscriptions/checkout?preapproval_id=abc123&activation=true'),
    'https://www.mercadopago.com.ar/subscriptions/checkout?preapproval_id=abc123'
  );
  assert.equal(
    billingProvider.normalizeMercadoPagoCheckoutUrl('https://www.mercadopago.com.ar/subscriptions/checkout?preapproval_id=abc123'),
    'https://www.mercadopago.com.ar/subscriptions/checkout?preapproval_id=abc123'
  );
});

test('createCheckoutSession de Mercado Pago responde 503 si faltan credenciales', async () => {
  const restoreEnv = withEnv({
    BILLING_ENABLED: 'true',
    BILLING_PROVIDER: 'mercadopago',
    MERCADOPAGO_ACCESS_TOKEN: undefined,
    MERCADOPAGO_WEBHOOK_SECRET: undefined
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

test('handleWebhook de Mercado Pago rechaza una firma inválida antes de tocar la DB', async () => {
  const restoreEnv = withEnv(MP_ENV);
  try {
    await assert.rejects(
      () => billingProvider.handleWebhook({
        query: { 'data.id': 'preapproval_123', type: 'subscription_preapproval' },
        headers: { 'x-signature': 'ts=1,v1=invalid', 'x-request-id': 'req-123' },
        body: {}
      }),
      (error) => error.statusCode === 400 && error.code === 'INVALID_SIGNATURE'
    );
  } finally {
    restoreEnv();
  }
});

test('handleWebhook de Mercado Pago valida firma y deduplica eventos', async () => {
  const restoreEnv = withEnv(MP_ENV);
  const originalGetConnection = db.getConnection;
  const queries = [];
  const connection = {
    async beginTransaction() {},
    async commit() {},
    async rollback() {},
    release() {},
    async query(sql, params) {
      queries.push({ sql, params });
      if (sql.includes('SELECT id FROM billing_events')) return [[{ id: 9 }]];
      throw new Error(`Query no esperada: ${sql}`);
    }
  };
  db.getConnection = async () => connection;

  try {
    const dataId = 'preapproval_123';
    const requestId = 'req-123';
    const now = Math.floor(Date.now() / 1000);
    const result = await billingProvider.handleWebhook({
      query: { 'data.id': dataId, type: 'subscription_preapproval' },
      headers: {
        'x-signature': signMercadoPago({ dataId, requestId, secret: MP_ENV.MERCADOPAGO_WEBHOOK_SECRET, ts: now }),
        'x-request-id': requestId
      },
      body: { id: 777, action: 'updated', type: 'subscription_preapproval', data: { id: dataId } }
    });

    assert.equal(result.received, true);
    assert.equal(result.duplicate, true);
    assert.equal(queries.length, 1);
  } finally {
    db.getConnection = originalGetConnection;
    restoreEnv();
  }
});
