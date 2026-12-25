const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../config/database');
const { getEntitlements } = require('../services/entitlements');
const billingController = require('../controllers/billingController');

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

test('por defecto el usuario es gratis, sin anuncios y sin pagos habilitados', async () => {
  const restoreEnv = withEnv({ BILLING_ENABLED: undefined, ADS_ENABLED: undefined });
  try {
    const entitlements = await getEntitlements(1);
    assert.equal(entitlements.plan, 'free');
    assert.equal(entitlements.premium, false);
    assert.equal(entitlements.adsEnabled, false);
    assert.equal(entitlements.ads.enabled, false);
    assert.equal(entitlements.billingEnabled, false);
    assert.equal(entitlements.features.export, true);
  } finally {
    restoreEnv();
  }
});

test('con anuncios activos, Premium los desactiva', async () => {
  const restoreEnv = withEnv({ BILLING_ENABLED: 'true', ADS_ENABLED: 'true' });
  const originalQuery = db.query;
  db.query = async () => [[{
    code: 'premium',
    nombre: 'Premium',
    current_period_end: '2027-01-01'
  }]];

  try {
    const entitlements = await getEntitlements(5);
    assert.equal(entitlements.plan, 'premium');
    assert.equal(entitlements.premium, true);
    assert.equal(entitlements.adsEnabled, false);
    assert.equal(entitlements.ads.enabled, false);
    assert.equal(entitlements.billingEnabled, true);
    assert.equal(entitlements.expiresAt, '2027-01-01');
  } finally {
    db.query = originalQuery;
    restoreEnv();
  }
});

test('checkout responde 503 BILLING_DISABLED sin proveedor configurado', async () => {
  const res = createRes();
  await billingController.createCheckout({ user: { id: 1 }, body: { plan: 'premium' } }, res);
  assert.equal(res.statusCode, 503);
  assert.equal(res.body.code, 'BILLING_DISABLED');
});

test('getPlans devuelve los planes con billingEnabled apagado', async () => {
  const restoreEnv = withEnv({ BILLING_ENABLED: undefined });
  const originalQuery = db.query;
  db.query = async () => [[
    { code: 'free', nombre: 'Gratis', descripcion: 'Básico', precio_centavos: 0, moneda: 'ARS', periodo: 'monthly' },
    { code: 'premium', nombre: 'Premium', descripcion: 'Extras', precio_centavos: 0, moneda: 'ARS', periodo: 'monthly' }
  ]];

  try {
    const res = createRes();
    await billingController.getPlans({}, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.billingEnabled, false);
    assert.equal(res.body.billingConfigured, false);
    assert.equal(res.body.plans.length, 2);
  } finally {
    db.query = originalQuery;
    restoreEnv();
  }
});
