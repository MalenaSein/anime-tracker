const fs = require('fs');
const path = require('path');

// Directorio de subidas LEGADO. Hoy las imágenes se guardan en la base de
// datos (tabla `media`) y se sirven por `GET /uploads/:folder/:file`; este
// directorio solo se usa como fallback para archivos viejos que sigan en disco
// (por ejemplo en desarrollo local).
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, '..', 'uploads');
const AVATAR_DIR = path.join(UPLOAD_DIR, 'avatars');
const BANNER_DIR = path.join(UPLOAD_DIR, 'banners');
const CLUB_AVATAR_DIR = path.join(UPLOAD_DIR, 'club-avatars');
const CLUB_COVER_DIR = path.join(UPLOAD_DIR, 'club-covers');

// Ruta pública con la que se sirven los archivos (coincide con el static de app.js).
const PUBLIC_UPLOAD_PATH = process.env.PUBLIC_UPLOAD_PATH || '/uploads';

// Máximo del archivo crudo. El transporte es base64 dentro de un JSON, por lo
// que se mantiene por debajo del límite global de express.json (4 MB).
const MAX_AVATAR_BYTES = Number(process.env.AVATAR_MAX_BYTES) || 1024 * 1024;
const MAX_BANNER_BYTES = Number(process.env.BANNER_MAX_BYTES) || 2 * 1024 * 1024;

function ensureUploadDirs() {
  fs.mkdirSync(AVATAR_DIR, { recursive: true });
  fs.mkdirSync(BANNER_DIR, { recursive: true });
  fs.mkdirSync(CLUB_AVATAR_DIR, { recursive: true });
  fs.mkdirSync(CLUB_COVER_DIR, { recursive: true });
}

module.exports = {
  UPLOAD_DIR,
  AVATAR_DIR,
  BANNER_DIR,
  CLUB_AVATAR_DIR,
  CLUB_COVER_DIR,
  PUBLIC_UPLOAD_PATH,
  MAX_AVATAR_BYTES,
  MAX_BANNER_BYTES,
  ensureUploadDirs
};
