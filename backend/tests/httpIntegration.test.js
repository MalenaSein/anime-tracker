const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-http';

const db = require('../config/database');
const { app } = require('../app');
const { startTestServer, request } = require('./httpTestClient');

let server;

before(async () => {
  server = await startTestServer(app);
});

after(() => {
  server?.close();
});

// Reemplaza db.query con rutas declarativas [matcher, resultado].
function mockDb(routes = []) {
  const original = db.query;
  db.query = async (sql, params) => {
    for (const [matcher, result] of routes) {
      const matches = matcher instanceof RegExp ? matcher.test(sql) : sql.includes(matcher);
      if (matches) return typeof result === 'function' ? result(sql, params) : result;
    }
    return [[]];
  };
  return () => { db.query = original; };
}

function legacyToken(payload = { id: 1, username: 'tester' }, options = {}) {
  return jwt.sign(payload, process.env.JWT_SECRET, options);
}

test('/health no filtra datos internos y devuelve solo el estado público', async () => {
  const res = await request(server, 'GET', '/health');
  assert.equal(res.status, 503);
  assert.deepEqual(Object.keys(res.body).sort(), ['commit', 'db', 'email', 'push', 'status', 'uptime']);
  assert.equal(typeof res.body.db.ready, 'boolean');
  assert.equal(typeof res.body.db.initializing, 'boolean');
  assert.equal(typeof res.body.push.configured, 'boolean');
  assert.equal(typeof res.body.push.schedulerRunning, 'boolean');
  assert.equal(typeof res.body.email.configured, 'boolean');

  const raw = JSON.stringify(res.body);
  for (const leak of ['missingEnv', 'lastError', 'DB_HOST', 'attempts', 'lastAttemptAt']) {
    assert.equal(raw.includes(leak), false, `No debe filtrar ${leak}`);
  }
});

test('CORS bloquea orígenes no permitidos y acepta los permitidos', async () => {
  const blocked = await request(server, 'GET', '/ping', { headers: { Origin: 'https://evil.example' } });
  assert.equal(blocked.status, 403);

  const allowed = await request(server, 'GET', '/ping', { headers: { Origin: 'http://localhost:3000' } });
  assert.equal(allowed.status, 200);
  assert.equal(allowed.headers.get('access-control-allow-origin'), 'http://localhost:3000');
});

test('sirve imágenes de publicaciones almacenadas en media', async () => {
  const restore = mockDb([
    ['FROM media WHERE path', [[{
      mime: 'image/png',
      bytes: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    }]]]
  ]);
  try {
    const res = await request(server, 'GET', '/uploads/club-posts/5-abc.png');
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'image/png');
    assert.match(res.headers.get('cache-control'), /immutable/);
    assert.ok(res.body.length > 0);
  } finally {
    restore();
  }
});

test('responde 404 en rutas desconocidas y 400 con JSON inválido', async () => {
  const notFound = await request(server, 'GET', '/api/inexistente');
  assert.equal(notFound.status, 404);

  const badJson = await request(server, 'POST', '/api/animes', { body: '{esto no es json' });
  assert.equal(badJson.status, 400);
  assert.match(badJson.body.error, /JSON inválido/);
});

test('protege las rutas: falta token, formato inválido y token corrupto', async () => {
  const missing = await request(server, 'GET', '/api/animes');
  assert.equal(missing.status, 401);
  assert.match(missing.body.error, /token/i);

  const malformed = await request(server, 'GET', '/api/animes', { headers: { authorization: 'abc' } });
  assert.equal(malformed.status, 401);

  const invalid = await request(server, 'GET', '/api/animes', { token: 'no-es-un-jwt' });
  assert.equal(invalid.status, 401);
  assert.match(invalid.body.error, /inválido/i);
});

test('rechaza JWT expirado con código TOKEN_EXPIRED', async () => {
  const expired = legacyToken({ id: 1, username: 'tester' }, { expiresIn: -10 });
  const res = await request(server, 'GET', '/api/animes', { token: expired });
  assert.equal(res.status, 401);
  assert.equal(res.body.code, 'TOKEN_EXPIRED');
});

test('acepta un JWT legacy válido y devuelve los animes del usuario', async () => {
  const restore = mockDb([
    ['SELECT id, email, username FROM usuarios', [[{ id: 1, email: 'tester@example.com', username: 'tester' }]]],
    [/SELECT \* FROM animes/, [[{ id: 7, nombre: 'Bleach', estado: 'viendo' }]]]
  ]);

  try {
    const res = await request(server, 'GET', '/api/animes', { token: legacyToken() });
    assert.equal(res.status, 200);
    assert.equal(Array.isArray(res.body), true);
    assert.equal(res.body[0].nombre, 'Bleach');
  } finally {
    restore();
  }
});

test('rechaza un JWT legacy válido si la cuenta ya no existe', async () => {
  const restore = mockDb([
    ['SELECT id, email, username FROM usuarios', [[]]]
  ]);

  try {
    const res = await request(server, 'GET', '/api/animes', { token: legacyToken() });
    assert.equal(res.status, 401);
    assert.equal(res.body.code, 'USER_NOT_FOUND');
  } finally {
    restore();
  }
});

test('IDOR: actualizar un anime ajeno devuelve 404', async () => {
  const restore = mockDb([
    ['SELECT id, email, username FROM usuarios', [[{ id: 1, email: 'tester@example.com', username: 'tester' }]]],
    // La comprobación de pertenencia (id + user_id) no encuentra filas.
    [/SELECT \* FROM animes WHERE id = \? AND user_id = \?/, [[]]]
  ]);

  try {
    const res = await request(server, 'PUT', '/api/animes/999', {
      token: legacyToken(),
      body: { nombre: 'Hackeado' }
    });
    assert.equal(res.status, 404);
  } finally {
    restore();
  }
});

test('IDOR: calificaciones de un anime ajeno devuelven 404', async () => {
  const restore = mockDb([
    ['SELECT id, email, username FROM usuarios', [[{ id: 1, email: 'tester@example.com', username: 'tester' }]]],
    [/SELECT id FROM animes WHERE id = \? AND user_id = \?/, [[]]]
  ]);

  try {
    const res = await request(server, 'GET', '/api/animes/999/ratings', { token: legacyToken() });
    assert.equal(res.status, 404);
  } finally {
    restore();
  }
});

test('IDOR: actualizar un horario ajeno devuelve 404', async () => {
  const restore = mockDb([
    ['SELECT id, email, username FROM usuarios', [[{ id: 1, email: 'tester@example.com', username: 'tester' }]]],
    [/SELECT \* FROM schedules WHERE id = \? AND user_id = \?/, [[]]]
  ]);

  try {
    const res = await request(server, 'PUT', '/api/schedules/999', {
      token: legacyToken(),
      body: { hour: 10 }
    });
    assert.equal(res.status, 404);
  } finally {
    restore();
  }
});

test('/api/internal/run-scheduler responde 503 si no hay secreto configurado', async () => {
  const previous = process.env.INTERNAL_CRON_SECRET;
  delete process.env.INTERNAL_CRON_SECRET;
  try {
    const res = await request(server, 'POST', '/api/internal/run-scheduler');
    assert.equal(res.status, 503);
  } finally {
    if (previous === undefined) delete process.env.INTERNAL_CRON_SECRET;
    else process.env.INTERNAL_CRON_SECRET = previous;
  }
});

test('/api/internal/run-scheduler rechaza un token inválido', async () => {
  const previous = process.env.INTERNAL_CRON_SECRET;
  process.env.INTERNAL_CRON_SECRET = 'secreto-de-prueba';
  try {
    const res = await request(server, 'POST', '/api/internal/run-scheduler', {
      headers: { 'x-internal-token': 'incorrecto' }
    });
    assert.equal(res.status, 401);
  } finally {
    if (previous === undefined) delete process.env.INTERNAL_CRON_SECRET;
    else process.env.INTERNAL_CRON_SECRET = previous;
  }
});

test('/api/internal/run-scheduler ejecuta el scheduler con el token válido', async () => {
  const previous = process.env.INTERNAL_CRON_SECRET;
  process.env.INTERNAL_CRON_SECRET = 'secreto-de-prueba';
  const restore = mockDb([]);
  try {
    const res = await request(server, 'POST', '/api/internal/run-scheduler', {
      headers: { 'x-internal-token': 'secreto-de-prueba' }
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
  } finally {
    restore();
    if (previous === undefined) delete process.env.INTERNAL_CRON_SECRET;
    else process.env.INTERNAL_CRON_SECRET = previous;
  }
});
