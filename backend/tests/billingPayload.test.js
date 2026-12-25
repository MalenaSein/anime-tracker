const test = require('node:test');
const assert = require('node:assert/strict');
const { serializeBillingPayload, MAX_PAYLOAD_LENGTH } = require('../utils/billingPayload');

test('serializa un payload normal a JSON', () => {
  const json = serializeBillingPayload({ id: 'evt_1', type: 'payment' });
  assert.equal(json, JSON.stringify({ id: 'evt_1', type: 'payment' }));
});

test('trunca payloads que superan el máximo', () => {
  const huge = { data: 'x'.repeat(MAX_PAYLOAD_LENGTH + 100) };
  const json = serializeBillingPayload(huge);
  const parsed = JSON.parse(json);
  assert.equal(parsed.truncated, true);
  assert.ok(json.length < MAX_PAYLOAD_LENGTH);
});

test('maneja cuerpos nulos o no serializables', () => {
  assert.equal(serializeBillingPayload(null), '{}');

  const circular = {};
  circular.self = circular;
  assert.equal(JSON.parse(serializeBillingPayload(circular)).truncated, true);
});
