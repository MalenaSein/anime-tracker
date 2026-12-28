const test = require('node:test');
const assert = require('node:assert');
const { t, resolveLanguage, normalizeLanguage, SUPPORTED_LANGUAGES } = require('../i18n');

test('normalizeLanguage resuelve variantes y cae al default', () => {
  assert.strictEqual(normalizeLanguage('en'), 'en');
  assert.strictEqual(normalizeLanguage('en-US,en;q=0.9'), 'en');
  assert.strictEqual(normalizeLanguage('es-AR'), 'es');
  assert.strictEqual(normalizeLanguage('fr'), 'es');
  assert.strictEqual(normalizeLanguage(undefined), 'es');
});

test('expone los idiomas soportados', () => {
  assert.deepStrictEqual(SUPPORTED_LANGUAGES, ['es', 'en']);
});

test('t traduce por idioma e interpola parámetros', () => {
  assert.strictEqual(t('es', 'notifications.friendRequest.title'), 'Nueva solicitud de amistad');
  assert.strictEqual(
    t('en', 'notifications.friendRequest.body', { actor: 'Ana' }),
    'Ana sent you a friend request'
  );
});

test('t devuelve la clave cuando no existe', () => {
  assert.strictEqual(t('es', 'errors.no.existe'), 'errors.no.existe');
});

test('resolveLanguage prioriza el idioma del usuario sobre el header', () => {
  const req = { user: { language: 'en' }, headers: { 'accept-language': 'es-AR' } };
  assert.strictEqual(resolveLanguage(req), 'en');
});

test('resolveLanguage usa Accept-Language cuando no hay usuario', () => {
  const req = { headers: { 'accept-language': 'en-GB,en;q=0.8' } };
  assert.strictEqual(resolveLanguage(req), 'en');
});

test('resolveLanguage cae al default sin datos', () => {
  assert.strictEqual(resolveLanguage({}), 'es');
  assert.strictEqual(resolveLanguage(undefined), 'es');
});
