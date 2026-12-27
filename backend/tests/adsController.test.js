const test = require('node:test');
const assert = require('node:assert/strict');

const entitlementsPath = require.resolve('../services/entitlements');
const adsServicePath = require.resolve('../services/adsService');

let currentEntitlements = { adsEnabled: false, premium: false };
let adForSlotResult = { ad: null, needsConsent: false };
const consentCalls = [];

require.cache[entitlementsPath] = {
  id: entitlementsPath,
  filename: entitlementsPath,
  loaded: true,
  exports: { getEntitlements: async () => currentEntitlements }
};

require.cache[adsServicePath] = {
  id: adsServicePath,
  filename: adsServicePath,
  loaded: true,
  exports: {
    getAdForSlot: async () => adForSlotResult,
    setAdsConsent: async (userId, consent) => { consentCalls.push([userId, consent]); }
  }
};

const adsController = require('../controllers/adsController');

function mockRes() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; }
  };
}

test('getAd rechaza un slot vacío con 400', async () => {
  const res = mockRes();
  await adsController.getAd({ params: { slot: '   ' }, user: { id: 1 } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /inválido/i);
});

test('getAd devuelve ad null cuando la publicidad está deshabilitada', async () => {
  currentEntitlements = { adsEnabled: false, premium: false };
  const res = mockRes();
  await adsController.getAd({ params: { slot: 'sidebar' }, user: { id: 1 } }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { ad: null, adsEnabled: false, reason: 'disabled' });
});

test('getAd devuelve ad null con reason premium para usuarios premium', async () => {
  currentEntitlements = { adsEnabled: false, premium: true };
  const res = mockRes();
  await adsController.getAd({ params: { slot: 'sidebar' }, user: { id: 1 } }, res);
  assert.deepEqual(res.body, { ad: null, adsEnabled: false, reason: 'premium' });
});

test('getAd devuelve el anuncio del servicio cuando la publicidad está habilitada', async () => {
  currentEntitlements = { adsEnabled: true, premium: false };
  adForSlotResult = { ad: { id: 5, title: 'Promo' }, needsConsent: true };
  const res = mockRes();
  await adsController.getAd({ params: { slot: 'sidebar' }, user: { id: 7 } }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { adsEnabled: true, ad: { id: 5, title: 'Promo' }, needsConsent: true });
});

test('setConsent exige un booleano', async () => {
  const res = mockRes();
  await adsController.setConsent({ body: { consent: 'yes' }, user: { id: 1 } }, res);
  assert.equal(res.statusCode, 400);
});

test('setConsent guarda el consentimiento y responde con el valor', async () => {
  consentCalls.length = 0;
  const res = mockRes();
  await adsController.setConsent({ body: { consent: true }, user: { id: 9 } }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { adsConsent: true });
  assert.deepEqual(consentCalls, [[9, true]]);
});
