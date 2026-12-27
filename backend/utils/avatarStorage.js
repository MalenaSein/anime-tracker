const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const logger = require('../utils/logger');
const {
  AVATAR_DIR,
  BANNER_DIR,
  CLUB_AVATAR_DIR,
  CLUB_COVER_DIR,
  PUBLIC_UPLOAD_PATH,
  MAX_AVATAR_BYTES,
  MAX_BANNER_BYTES,
  ensureUploadDirs
} = require('../config/storage');

const DATA_URL_REGEX = /^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/=\s]+)$/i;

const EXT_BY_MIME = {
  png: 'png',
  jpg: 'jpg',
  jpeg: 'jpg',
  webp: 'webp'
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

function saveImage(directory, publicFolder, userId, buffer, ext) {
  ensureUploadDirs();
  const fileName = `${userId}-${crypto.randomBytes(8).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(directory, fileName), buffer);
  return `${PUBLIC_UPLOAD_PATH}/${publicFolder}/${fileName}`;
}

// Guarda el avatar y devuelve su ruta pública relativa (/uploads/avatars/...).
function saveAvatar(userId, buffer, ext) {
  return saveImage(AVATAR_DIR, 'avatars', userId, buffer, ext);
}

// Guarda el banner y devuelve su ruta pública relativa (/uploads/banners/...).
function saveBanner(userId, buffer, ext) {
  return saveImage(BANNER_DIR, 'banners', userId, buffer, ext);
}

// Guarda el avatar de un club (/uploads/club-avatars/...).
function saveClubAvatar(clubId, buffer, ext) {
  return saveImage(CLUB_AVATAR_DIR, 'club-avatars', clubId, buffer, ext);
}

// Guarda la portada de un club (/uploads/club-covers/...).
function saveClubCover(clubId, buffer, ext) {
  return saveImage(CLUB_COVER_DIR, 'club-covers', clubId, buffer, ext);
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

function isLocalClubAvatarUrl(url) {
  return isLocalImageUrl(url, 'club-avatars');
}

function isLocalClubCoverUrl(url) {
  return isLocalImageUrl(url, 'club-covers');
}

function deleteLocalImageUrl(directory, folder, url) {
  if (!isLocalImageUrl(url, folder)) return;
  const fileName = path.basename(url);
  // Defensa extra: el nombre generado nunca contiene separadores.
  if (!/^[A-Za-z0-9_-]+\.(png|jpg|webp)$/.test(fileName)) return;

  try {
    fs.unlinkSync(path.join(directory, fileName));
  } catch (error) {
    if (error.code !== 'ENOENT') {
      logger.warn('⚠️ No se pudo borrar la imagen anterior:', error.message);
    }
  }
}

// Borra un avatar local previo. Ignora URLs externas y errores.
function deleteLocalAvatarUrl(url) {
  deleteLocalImageUrl(AVATAR_DIR, 'avatars', url);
}

// Borra un banner local previo. Ignora URLs externas y errores.
function deleteLocalBannerUrl(url) {
  deleteLocalImageUrl(BANNER_DIR, 'banners', url);
}

// Borra un avatar de club local previo. Ignora URLs externas y errores.
function deleteLocalClubAvatarUrl(url) {
  deleteLocalImageUrl(CLUB_AVATAR_DIR, 'club-avatars', url);
}

// Borra una portada de club local previa. Ignora URLs externas y errores.
function deleteLocalClubCoverUrl(url) {
  deleteLocalImageUrl(CLUB_COVER_DIR, 'club-covers', url);
}

module.exports = {
  parseImageDataUrl,
  saveAvatar,
  saveBanner,
  saveClubAvatar,
  saveClubCover,
  isLocalAvatarUrl,
  isLocalBannerUrl,
  isLocalClubAvatarUrl,
  isLocalClubCoverUrl,
  deleteLocalAvatarUrl,
  deleteLocalBannerUrl,
  deleteLocalClubAvatarUrl,
  deleteLocalClubCoverUrl,
  sniffImageType,
  MAX_AVATAR_BYTES,
  MAX_BANNER_BYTES
};
