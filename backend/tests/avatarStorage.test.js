const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('os');
const path = require('path');
const fs = require('fs');

// Configuramos un directorio temporal y un límite chico antes de requerir el módulo.
process.env.UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'anime-avatar-'));
process.env.PUBLIC_UPLOAD_PATH = '/uploads';
process.env.AVATAR_MAX_BYTES = '64';
process.env.BANNER_MAX_BYTES = '64';

const {
  parseImageDataUrl,
  saveAvatar,
  saveBanner,
  deleteLocalAvatarUrl,
  deleteLocalBannerUrl,
  isLocalAvatarUrl,
  isLocalBannerUrl
} = require('../utils/avatarStorage');
const { AVATAR_DIR, BANNER_DIR } = require('../config/storage');

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0, 0, 0, 0]), Buffer.from('WEBP')]);

const dataUrl = (mime, buffer) => `data:image/${mime};base64,${buffer.toString('base64')}`;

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

test('saveAvatar escribe el archivo y devuelve su ruta pública', () => {
  const url = saveAvatar(42, PNG, 'png');
  assert.match(url, /^\/uploads\/avatars\/42-[0-9a-f]+\.png$/);
  assert.equal(fs.existsSync(path.join(AVATAR_DIR, path.basename(url))), true);
});

test('deleteLocalAvatarUrl borra archivos locales e ignora URLs externas', () => {
  const url = saveAvatar(7, PNG, 'png');
  const filePath = path.join(AVATAR_DIR, path.basename(url));
  assert.equal(fs.existsSync(filePath), true);

  deleteLocalAvatarUrl(url);
  assert.equal(fs.existsSync(filePath), false);

  // No debe lanzar ni tocar rutas externas o sospechosas.
  deleteLocalAvatarUrl('https://cdn.example/avatar.png');
  deleteLocalAvatarUrl('/uploads/avatars/../../etc/passwd');
});

test('isLocalAvatarUrl distingue rutas locales de externas', () => {
  assert.equal(isLocalAvatarUrl('/uploads/avatars/1-abc.png'), true);
  assert.equal(isLocalAvatarUrl('https://cdn.example/a.png'), false);
});

test('saveBanner escribe el archivo en banners y devuelve su ruta pública', () => {
  const url = saveBanner(42, PNG, 'png');
  assert.match(url, /^\/uploads\/banners\/42-[0-9a-f]+\.png$/);
  assert.equal(fs.existsSync(path.join(BANNER_DIR, path.basename(url))), true);
});

test('parseImageDataUrl respeta el límite del banner', () => {
  const huge = Buffer.concat([PNG, Buffer.alloc(100)]);
  assert.equal(parseImageDataUrl(dataUrl('png', huge), 100), null);
  assert.equal(parseImageDataUrl(dataUrl('png', huge), 128).ext, 'png');
});

test('deleteLocalBannerUrl borra banners locales e ignora URLs externas', () => {
  const url = saveBanner(9, PNG, 'png');
  const filePath = path.join(BANNER_DIR, path.basename(url));
  assert.equal(fs.existsSync(filePath), true);

  deleteLocalBannerUrl(url);
  assert.equal(fs.existsSync(filePath), false);

  deleteLocalBannerUrl('https://cdn.example/banner.png');
  deleteLocalBannerUrl('/uploads/banners/../../etc/passwd');
});

test('isLocalBannerUrl distingue banners locales de externos', () => {
  assert.equal(isLocalBannerUrl('/uploads/banners/1-abc.webp'), true);
  assert.equal(isLocalBannerUrl('/uploads/avatars/1-abc.webp'), false);
  assert.equal(isLocalBannerUrl('https://cdn.example/banner.png'), false);
});
