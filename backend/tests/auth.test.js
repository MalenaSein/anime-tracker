const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'anime-auth-'));
process.env.PUBLIC_UPLOAD_PATH = '/uploads';

const db = require('../config/database');
const admin = require('../config/firebase');
const authController = require('../controllers/authController');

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

function mockQuery(handler) {
  const original = db.query;
  db.query = handler;
  return () => {
    db.query = original;
  };
}

test('changeUsername funciona sin JWT_SECRET y no devuelve token', async () => {
  const previousSecret = process.env.JWT_SECRET;
  delete process.env.JWT_SECRET;

  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('SELECT id FROM usuarios WHERE username')) return [[]];
    if (sql.includes('UPDATE usuarios SET username')) return [{}];
    if (sql.includes('SELECT id, username, email FROM usuarios')) {
      return [[{ id: 1, username: 'nuevo', email: 'test@example.com' }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await authController.changeUsername(
      { user: { id: 1 }, body: { newUsername: 'nuevo' } },
      res
    );

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.user.username, 'nuevo');
    assert.equal('token' in res.body, false);
  } finally {
    restoreDb();
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});

test('changeUsername devuelve token cuando JWT_SECRET está configurado', async () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'secreto-de-prueba';

  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('SELECT id FROM usuarios WHERE username')) return [[]];
    if (sql.includes('UPDATE usuarios SET username')) return [{}];
    if (sql.includes('SELECT id, username, email FROM usuarios')) {
      return [[{ id: 1, username: 'nuevo', email: 'test@example.com' }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await authController.changeUsername(
      { user: { id: 1 }, body: { newUsername: 'nuevo' } },
      res
    );

    assert.equal(res.statusCode, 200);
    assert.equal(typeof res.body.token, 'string');
  } finally {
    restoreDb();
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});

test('getMe expone hasPassword según la contraseña local', async () => {
  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('FROM usuarios u')) {
      return [[{ id: 1, username: 'u', email: 'u@example.com', password: 'FIREBASE_AUTH' }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await authController.getMe({ user: { id: 1, authMethod: 'firebase' } }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.hasPassword, false);
    assert.equal('password' in res.body, false);
  } finally {
    restoreDb();
  }
});

test('authMiddleware devuelve 503 si MySQL falla con token Firebase válido', async () => {
  Object.defineProperty(admin, 'apps', { value: [{}], configurable: true, writable: true });
  Object.defineProperty(admin, 'auth', {
    value: () => ({
      verifyIdToken: async () => ({ uid: 'uid-1', email: 'user@example.com' })
    }),
    configurable: true,
    writable: true
  });

  const restoreDb = mockQuery(async () => {
    const error = new Error('connect ECONNREFUSED');
    error.code = 'ECONNREFUSED';
    throw error;
  });

  const authMiddleware = require('../middleware/authMiddleware');

  try {
    const res = createRes();
    let nextCalled = false;
    await authMiddleware(
      { headers: { authorization: 'Bearer token-valido' } },
      res,
      () => { nextCalled = true; }
    );

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 503);
    assert.equal(res.body.code, 'DB_UNAVAILABLE');
  } finally {
    restoreDb();
    delete admin.apps;
    delete admin.auth;
  }
});

test('authMiddleware bloquea vínculo legacy si el email de Firebase no está verificado', async () => {
  Object.defineProperty(admin, 'apps', { value: [{}], configurable: true, writable: true });
  Object.defineProperty(admin, 'auth', {
    value: () => ({
      verifyIdToken: async () => ({
        uid: 'uid-2',
        email: 'legacy@example.com',
        email_verified: false
      })
    }),
    configurable: true,
    writable: true
  });

  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('WHERE firebase_uid = ?')) return [[]];
    if (sql.includes('WHERE email = ?')) {
      return [[{ id: 5, username: 'legacy', email: 'legacy@example.com', firebase_uid: null }]];
    }
    throw new Error(`Query no esperada: ${sql}`);
  });

  const authMiddleware = require('../middleware/authMiddleware');

  try {
    const res = createRes();
    let nextCalled = false;
    await authMiddleware(
      { headers: { authorization: 'Bearer token-valido' } },
      res,
      () => { nextCalled = true; }
    );

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.code, 'EMAIL_NOT_VERIFIED');
  } finally {
    restoreDb();
    delete admin.apps;
    delete admin.auth;
  }
});

test('authMiddleware vincula cuenta legacy cuando el email está verificado', async () => {
  Object.defineProperty(admin, 'apps', { value: [{}], configurable: true, writable: true });
  Object.defineProperty(admin, 'auth', {
    value: () => ({
      verifyIdToken: async () => ({
        uid: 'uid-3',
        email: 'legacy@example.com',
        email_verified: true
      })
    }),
    configurable: true,
    writable: true
  });

  const restoreDb = mockQuery(async (sql) => {
    if (sql.includes('WHERE firebase_uid = ?')) return [[]];
    if (sql.includes('WHERE email = ?')) {
      return [[{ id: 6, username: 'legacy', email: 'legacy@example.com', firebase_uid: null }]];
    }
    if (sql.includes('UPDATE usuarios SET firebase_uid')) return [{}];
    throw new Error(`Query no esperada: ${sql}`);
  });

  const authMiddleware = require('../middleware/authMiddleware');

  try {
    const req = { headers: { authorization: 'Bearer token-valido' } };
    let nextCalled = false;
    await authMiddleware(req, createRes(), () => { nextCalled = true; });

    assert.equal(nextCalled, true);
    assert.equal(req.user.id, 6);
    assert.equal(req.user.username, 'legacy');
    assert.equal(req.user.firebase_uid, 'uid-3');
  } finally {
    restoreDb();
    delete admin.apps;
    delete admin.auth;
  }
});

test('deleteAccount borra las imágenes locales de avatar y banner de la base', async () => {
  const avatarUrl = '/uploads/avatars/1-abc.png';
  const bannerUrl = '/uploads/banners/1-def.jpg';
  const clubAvatar = '/uploads/club-avatars/9-aaa.png';
  const clubCover = '/uploads/club-covers/9-bbb.jpg';
  const deleted = [];

  const restoreDb = mockQuery(async (sql, params) => {
    if (sql === 'SELECT * FROM usuarios WHERE id = ?') {
      return [[{ id: 1, username: 'ana', password: 'FIREBASE_AUTH', firebase_uid: 'uid-1' }]];
    }
    if (sql.includes('SELECT avatar_url, banner_url FROM user_profiles')) {
      return [[{ avatar_url: avatarUrl, banner_url: bannerUrl }]];
    }
    if (sql.includes('SELECT avatar_url, cover_url FROM clubs WHERE owner_id = ?')) {
      return [[{ avatar_url: clubAvatar, cover_url: clubCover }]];
    }
    if (sql.startsWith('DELETE FROM media')) {
      deleted.push(params[0]);
      return [{}];
    }
    if (sql.startsWith('DELETE FROM usuarios')) return [{}];
    throw new Error(`Query no esperada: ${sql}`);
  });

  try {
    const res = createRes();
    await authController.deleteAccount({ user: { id: 1 }, body: {} }, res);
    await new Promise((resolve) => setImmediate(resolve));

    assert.equal(res.statusCode, 200);
    assert.deepEqual(
      deleted.sort(),
      [avatarUrl, bannerUrl, clubAvatar, clubCover].sort()
    );
  } finally {
    restoreDb();
  }
});
