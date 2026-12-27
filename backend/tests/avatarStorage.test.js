const test = require('node:test');
const assert = require('node:assert/strict');

// Límites chicos antes de requerir el módulo.
process.env.PUBLIC_UPLOAD_PATH = '/uploads';
process.env.AVATAR_MAX_BYTES = '64';
process.env.BANNER_MAX_BYTES = '64';

const db = require('../config/database');
const {
  parseImageDataUrl,
  saveAvatar,
  saveBanner,
  deleteLocalAvatarUrl,
  deleteLocalBannerUrl,
  isLocalAvatarUrl,
  isLocalBannerUrl
} = require('../utils/avatarStorage');

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0, 0, 0, 0]), Buffer.from('WEBP')]);

const dataUrl = (mime, buffer) => `data:image/${mime};base64,${buffer.toString('base64')}`;

function mockQuery(handler) {
  const original = db.query;
  db.query = handler;
  return () => { db.query = original; };
}

test('parseImageDataUrl acepta PNG, JPEG y WebP válidos', () => {
  assert.equal(parseImageDataUrl(dataUrl('png', PNG)).ext, 'png');
  assert.equal(parseImageDataUrl(dataUrl('jpeg', JPEG)).ext, 'jpg');
  assert.equal(parseImageDataUrl(dataUrl('webp', WEBP)).ext, 'webp');
});

test('parseImageDataUrl rechaza entradas inválidas o inconsistentes', () => {
  assert.equal(parseImageDataUrl('https://example.com/a.png'), null);
  assert.equal(parseImageDataUrl('no-es-data-url'), null);
  assert.equal(parseImageDataUrl(null), null);

  // MIME declarado png pero bytes JPEG → no coincide.
  assert.equal(parseImageDataUrl(dataUrl('png', JPEG)), null);

  // Supera el límite configurado (64 bytes).
  const huge = Buffer.concat([PNG, Buffer.alloc(100)]);
  assert.equal(parseImageDataUrl(dataUrl('png', huge)), null);
});

test('saveAvatar guarda en la base (media) y devuelve su ruta pública', async () => {
  const inserts = [];
  const restore = mockQuery(async (sql, params) => {
    inserts.push({ sql, params });
    return [{ insertId: 1 }];
  });

  try {
    const url = await saveAvatar(42, PNG, 'png');
    assert.match(url, /^\/uploads\/avatars\/42-[0-9a-f]+\.png$/);

    assert.equal(inserts.length, 1);
    assert.match(inserts[0].sql, /INSERT INTO media/);
    assert.equal(inserts[0].params[0], url);
    assert.equal(inserts[0].params[1], 'image/png');
    assert.deepEqual(inserts[0].params[2], PNG);
  } finally {
    restore();
  }
});

test('deleteLocalAvatarUrl borra en la base e ignora URLs externas o de otra carpeta', async () => {
  const deletes = [];
  const restore = mockQuery(async (sql, params) => {
    deletes.push({ sql, params });
    return [{ affectedRows: 1 }];
  });

  try {
    deleteLocalAvatarUrl('/uploads/avatars/1-abc.png');
    assert.equal(deletes.length, 1);
    assert.match(deletes[0].sql, /DELETE FROM media/);
    assert.equal(deletes[0].params[0], '/uploads/avatars/1-abc.png');

    // No debe borrar rutas externas ni de otra carpeta.
    deleteLocalAvatarUrl('https://cdn.example/avatar.png');
    deleteLocalAvatarUrl('/uploads/banners/1-abc.png');
    deleteLocalAvatarUrl('/uploads/avatars/../../etc/passwd');
    assert.equal(deletes.length, 1);
  } finally {
    restore();
  }
});

test('isLocalAvatarUrl distingue rutas locales de externas', () => {
  assert.equal(isLocalAvatarUrl('/uploads/avatars/1-abc.png'), true);
  assert.equal(isLocalAvatarUrl('https://cdn.example/a.png'), false);
});

test('saveBanner guarda en la base (media) con mime de imagen', async () => {
  const inserts = [];
  const restore = mockQuery(async (sql, params) => {
    inserts.push({ sql, params });
    return [{ insertId: 1 }];
  });

  try {
    const url = await saveBanner(42, PNG, 'png');
    assert.match(url, /^\/uploads\/banners\/42-[0-9a-f]+\.png$/);
    assert.equal(inserts[0].params[0], url);
    assert.equal(inserts[0].params[1], 'image/png');
  } finally {
    restore();
  }
});

test('parseImageDataUrl respeta el límite del banner', () => {
  const huge = Buffer.concat([PNG, Buffer.alloc(100)]);
  assert.equal(parseImageDataUrl(dataUrl('png', huge), 100), null);
  assert.equal(parseImageDataUrl(dataUrl('png', huge), 128).ext, 'png');
});

test('deleteLocalBannerUrl borra banners locales e ignora URLs externas', async () => {
  const deletes = [];
  const restore = mockQuery(async (sql, params) => {
    deletes.push({ sql, params });
    return [{ affectedRows: 1 }];
  });

  try {
    deleteLocalBannerUrl('/uploads/banners/9-abc.png');
    assert.equal(deletes.length, 1);
    assert.equal(deletes[0].params[0], '/uploads/banners/9-abc.png');

    deleteLocalBannerUrl('https://cdn.example/banner.png');
    deleteLocalBannerUrl('/uploads/banners/../../etc/passwd');
    assert.equal(deletes.length, 1);
  } finally {
    restore();
  }
});

test('isLocalBannerUrl distingue banners locales de externos', () => {
  assert.equal(isLocalBannerUrl('/uploads/banners/1-abc.webp'), true);
  assert.equal(isLocalBannerUrl('/uploads/avatars/1-abc.webp'), false);
  assert.equal(isLocalBannerUrl('https://cdn.example/banner.png'), false);
});
