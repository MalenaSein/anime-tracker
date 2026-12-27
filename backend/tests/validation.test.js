const test = require('node:test');
const assert = require('node:assert/strict');
const {
  isNonEmptyString,
  isValidEmail,
  toInteger,
  isValidEstado,
  isValidRating,
  isValidMinute,
  isValidHttpsUrl
} = require('../utils/validation');

test('isNonEmptyString valida strings con contenido', () => {
  assert.equal(isNonEmptyString('Naruto'), true);
  assert.equal(isNonEmptyString('   '), false);
  assert.equal(isNonEmptyString(null), false);
});

test('isValidEmail valida formato de email', () => {
  assert.equal(isValidEmail('test@example.com'), true);
  assert.equal(isValidEmail('test@'), false);
  assert.equal(isValidEmail('sin-arroba.com'), false);
  // usuarios.email es VARCHAR(100): se rechaza lo que exceda el tope.
  assert.equal(isValidEmail(`${'a'.repeat(95)}@example.com`), false);
  assert.equal(isValidEmail(`${'a'.repeat(88)}@example.com`), true);
});

test('toInteger convierte solo números enteros', () => {
  assert.equal(toInteger('5'), 5);
  assert.equal(toInteger(0), 0);
  assert.equal(toInteger('5.5'), null);
  assert.equal(toInteger('abc'), null);
  assert.equal(toInteger(true), null);
  assert.equal(toInteger(''), null);
  assert.equal(toInteger('   '), null);
});

test('isValidEstado acepta los estados del backend', () => {
  ['viendo', 'completado', 'abandonado', 'por_ver'].forEach((estado) => {
    assert.equal(isValidEstado(estado), true);
  });
  assert.equal(isValidEstado('pausado'), false);
  assert.equal(isValidEstado('otro'), false);
});

test('isValidRating acepta 0-5 y rechaza fuera de rango', () => {
  assert.equal(isValidRating(0), true);
  assert.equal(isValidRating(5), true);
  assert.equal(isValidRating(6), false);
  assert.equal(isValidRating(-1), false);
  assert.equal(isValidRating(''), false);
  assert.equal(isValidRating(null), true);
  assert.equal(isValidRating(undefined), true);
});

test('isValidMinute solo acepta 0, 15, 30 y 45', () => {
  [0, 15, 30, 45].forEach((minute) => assert.equal(isValidMinute(minute), true));
  assert.equal(isValidMinute(10), false);
  assert.equal(isValidMinute(60), false);
});

test('isValidHttpsUrl acepta solo URLs https válidas y acotadas', () => {
  assert.equal(isValidHttpsUrl('https://www.crunchyroll.com/watch/123'), true);
  assert.equal(isValidHttpsUrl('http://www.crunchyroll.com'), false);
  assert.equal(isValidHttpsUrl('javascript:alert(1)'), false);
  assert.equal(isValidHttpsUrl('https://'), false);
  assert.equal(isValidHttpsUrl(`https://example.com/${'a'.repeat(500)}`), false);
  assert.equal(isValidHttpsUrl(null), false);
});