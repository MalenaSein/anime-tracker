const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../config/database');
const adsService = require('../services/adsService');

function mockQuery(handler) {
  const original = db.query;
  db.query = handler;
  return () => { db.query = original; };
}

test('hasAdsConsent refleja la columna ads_consent', async () => {
  const restore = mockQuery(async (sql) => {
    if (sql.includes('SELECT ads_consent')) return [[{ ads_consent: 1 }]];
    throw new Error(`Query no esperada: ${sql}`);
  });
  try {
    assert.equal(await adsService.hasAdsConsent(1), true);
  } finally {
    restore();
  }
});

test('getAdForSlot pide consentimiento cuando falta', async () => {
  const restore = mockQuery(async (sql) => {
    if (sql.includes('SELECT ads_consent')) return [[{ ads_consent: 0 }]];
    throw new Error(`Query no esperada: ${sql}`);
  });
  try {
    const result = await adsService.getAdForSlot({ userId: 1, slot: 'top' });
    assert.equal(result.ad, null);
    assert.equal(result.needsConsent, true);
  } finally {
    restore();
  }
});

test('getAdForSlot aplica el tope diario de impresiones', async () => {
  const restore = mockQuery(async (sql) => {
    if (sql.includes('SELECT ads_consent')) return [[{ ads_consent: 1 }]];
    if (sql.includes('COUNT(*) AS total FROM ad_impressions')) {
      return [[{ total: adsService.MAX_IMPRESSIONS_PER_DAY }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });
  try {
    const result = await adsService.getAdForSlot({ userId: 1, slot: 'top' });
    assert.equal(result.ad, null);
    assert.equal(result.capped, true);
  } finally {
    restore();
  }
});

test('getAdForSlot devuelve una campaña y registra la impresión', async () => {
  let impressionParams;
  const restore = mockQuery(async (sql, params) => {
    if (sql.includes('SELECT ads_consent')) return [[{ ads_consent: 1 }]];
    if (sql.includes('COUNT(*) AS total FROM ad_impressions')) return [[{ total: 1 }]];
    if (sql.includes('FROM ad_campaigns')) {
      return [[{ id: 4, title: 'Campaña', body: 'x', image_url: null, click_url: 'https://a.example' }]];
    }
    if (sql.startsWith('INSERT INTO ad_impressions')) {
      impressionParams = params;
      return [{ affectedRows: 1 }];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });
  try {
    const result = await adsService.getAdForSlot({ userId: 7, slot: 'top' });
    assert.equal(result.ad.id, 4);
    assert.deepEqual(impressionParams, [4, 7]);
  } finally {
    restore();
  }
});

test('getAdForSlot devuelve null si no hay campañas activas', async () => {
  const restore = mockQuery(async (sql) => {
    if (sql.includes('SELECT ads_consent')) return [[{ ads_consent: 1 }]];
    if (sql.includes('COUNT(*) AS total FROM ad_impressions')) return [[{ total: 0 }]];
    if (sql.includes('FROM ad_campaigns')) return [[]];
    throw new Error(`Query no esperada: ${sql}`);
  });
  try {
    const result = await adsService.getAdForSlot({ userId: 1, slot: 'top' });
    assert.equal(result.ad, null);
    assert.equal(result.capped, false);
  } finally {
    restore();
  }
});

test('setAdsConsent crea el perfil y actualiza el consentimiento', async () => {
  const calls = [];
  const restore = mockQuery(async (sql, params) => {
    calls.push({ sql, params });
    return [{ affectedRows: 1 }];
  });
  try {
    const value = await adsService.setAdsConsent(3, true);
    assert.equal(value, true);
    assert.ok(calls.some((c) => c.sql.includes('INSERT IGNORE INTO user_profiles')));
    assert.ok(calls.some((c) => c.sql.includes('UPDATE user_profiles SET ads_consent')));
  } finally {
    restore();
  }
});
