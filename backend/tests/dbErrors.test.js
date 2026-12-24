const test = require('node:test');
const assert = require('node:assert/strict');
const { isDbUnavailableError, sendDbErrorOr500 } = require('../utils/dbErrors');

test('detecta errores de DB no disponible', () => {
  assert.equal(isDbUnavailableError({ code: 'ECONNREFUSED' }), true);
  assert.equal(isDbUnavailableError({ code: 'PROTOCOL_CONNECTION_LOST' }), true);
  assert.equal(isDbUnavailableError({ code: 'ER_DUP_ENTRY' }), false);
  assert.equal(isDbUnavailableError(new Error('x')), false);
});

test('sendDbErrorOr500 responde 503 para DB y 500 para el resto', () => {
  const createRes = () => ({
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; }
  });

  const dbRes = createRes();
  sendDbErrorOr500(dbRes, { code: 'ETIMEDOUT' });
  assert.equal(dbRes.statusCode, 503);

  const otherRes = createRes();
  sendDbErrorOr500(otherRes, new Error('boom'));
  assert.equal(otherRes.statusCode, 500);
  assert.equal(otherRes.body.error, 'Error interno del servidor');
});
