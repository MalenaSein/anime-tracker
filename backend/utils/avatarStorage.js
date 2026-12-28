const crypto = require('crypto');
const db = require('../config/database');
const logger = require('../utils/logger');
const {
  PUBLIC_UPLOAD_PATH,
  MAX_AVATAR_BYTES,
  MAX_BANNER_BYTES
} = require('../config/storage');

const DATA_URL_REGEX = /^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/=\s]+)$/i;

const EXT_BY_MIME = {
  png: 'png',
  jpg: 'jpg',
  jpeg: 'jpg',
  webp: 'webp'
};

const MIME_BY_EXT = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp'
};

// Verifica los bytes mágicos para no confiar solo en el MIME declarado.
function sniffImageType(buffer) {
  if (buffer.length >= 8 &&
    buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47 &&
    buffer[4] === 0x0d && buffer[5] === 0x0a && buffer[6] === 0x1a && buffer[7] === 0x0a) {
    return 'png';
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpg';
  }
  if (buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP') {
    return 'webp';
  }
  return null;
}

// Devuelve { buffer, ext } a partir de un data URL de imagen, o null si es inválido.
function parseImageDataUrl(value, maxBytes = MAX_AVATAR_BYTES) {
  if (typeof value !== 'string') return null;

  const match = value.match(DATA_URL_REGEX);
  if (!match) return null;

  const declaredType = EXT_BY_MIME[match[1].toLowerCase()];
  let buffer;
  try {
    buffer = Buffer.from(match[2].replace(/\s/g, ''), 'base64');
  } catch {
    return null;
  }

  if (buffer.length === 0 || buffer.length > maxBytes) return null;

  const sniffed = sniffImageType(buffer);
  if (!sniffed || !declaredType) return null;
  if (sniffed !== declaredType) return null;

  return { buffer, ext: declaredType };
}

// Guarda la imagen en la base de datos (tabla `media`) y devuelve su ruta
// pública relativa (/uploads/<folder>/...).
//
// Se guarda en la base y no en disco porque el hosting del backend puede
// tener filesystem efímero (p. ej. Render): así las imágenes sobreviven a
// los deploys y reinicios. La ruta pública se mantiene igual y se sirve
// desde `GET /uploads/:folder/:file` (ver app.js).
//
// `executor` permite pasar la conexión de una transacción abierta para que la
// fila `media` se revierta junto con el resto (evita blobs huérfanos).
async function saveImage(publicFolder, ownerId, buffer, ext, executor = db) {
  const fileName = `${ownerId}-${crypto.randomBytes(8).toString('hex')}.${ext}`;
  const publicPath = `${PUBLIC_UPLOAD_PATH}/${publicFolder}/${fileName}`;

  await executor.query(
    'INSERT INTO media (path, mime, bytes) VALUES (?, ?, ?)',
    [publicPath, MIME_BY_EXT[ext] || 'application/octet-stream', buffer]
  );

  return publicPath;
}

// Guarda el avatar y devuelve su ruta pública relativa (/uploads/avatars/...).
function saveAvatar(userId, buffer, ext, executor) {
  return saveImage('avatars', userId, buffer, ext, executor);
}

// Guarda el banner y devuelve su ruta pública relativa (/uploads/banners/...).
function saveBanner(userId, buffer, ext, executor) {
  return saveImage('banners', userId, buffer, ext, executor);
}

// Guarda el avatar de un club (/uploads/club-avatars/...).
function saveClubAvatar(clubId, buffer, ext, executor) {
  return saveImage('club-avatars', clubId, buffer, ext, executor);
}

// Guarda la portada de un club (/uploads/club-covers/...).
function saveClubCover(clubId, buffer, ext, executor) {
  return saveImage('club-covers', clubId, buffer, ext, executor);
}

// Guarda la imagen de una publicación de club (/uploads/club-posts/...).
function saveClubPost(clubId, buffer, ext, executor) {
  return saveImage('club-posts', clubId, buffer, ext, executor);
}

function isLocalImageUrl(url, folder) {
  return typeof url === 'string' && url.startsWith(`${PUBLIC_UPLOAD_PATH}/${folder}/`);
}

function isLocalAvatarUrl(url) {
  return isLocalImageUrl(url, 'avatars');
}

function isLocalBannerUrl(url) {
  return isLocalImageUrl(url, 'banners');
}

// Borra una imagen local de la base. Ignora URLs externas y errores.
const MEDIA_FILE_REGEX = /^[A-Za-z0-9_-]+\.(png|jpg|webp)$/;

function deleteMediaByPath(url) {
  if (typeof url !== 'string' || !url.startsWith(`${PUBLIC_UPLOAD_PATH}/`)) return;
  const fileName = url.slice(url.lastIndexOf('/') + 1);
  // Defensa extra: el nombre generado nunca contiene separadores ni "..".
  if (!MEDIA_FILE_REGEX.test(fileName)) return;
  db.query('DELETE FROM media WHERE path = ?', [url]).catch((error) => {
    logger.warn('⚠️ No se pudo borrar la imagen de la base:', error.message);
  });
}

function deleteLocalImageUrl(url, folder) {
  if (!isLocalImageUrl(url, folder)) return;
  deleteMediaByPath(url);
}

// Borra un avatar local previo. Ignora URLs externas y errores.
function deleteLocalAvatarUrl(url) {
  deleteLocalImageUrl(url, 'avatars');
}

// Borra un banner local previo. Ignora URLs externas y errores.
function deleteLocalBannerUrl(url) {
  deleteLocalImageUrl(url, 'banners');
}

// Borra un avatar de club local previo. Ignora URLs externas y errores.
function deleteLocalClubAvatarUrl(url) {
  deleteLocalImageUrl(url, 'club-avatars');
}

// Borra una portada de club local previa. Ignora URLs externas y errores.
function deleteLocalClubCoverUrl(url) {
  deleteLocalImageUrl(url, 'club-covers');
}

// Borra la imagen local previa de una publicación de club. Ignora URLs externas.
function deleteLocalClubPostImageUrl(url) {
  deleteLocalImageUrl(url, 'club-posts');
}

module.exports = {
  parseImageDataUrl,
  saveAvatar,
  saveBanner,
  saveClubAvatar,
  saveClubCover,
  saveClubPost,
  isLocalAvatarUrl,
  isLocalBannerUrl,
  deleteLocalAvatarUrl,
  deleteLocalBannerUrl,
  deleteLocalClubAvatarUrl,
  deleteLocalClubCoverUrl,
  deleteLocalClubPostImageUrl,
  MAX_AVATAR_BYTES,
  MAX_BANNER_BYTES
};
