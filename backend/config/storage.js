const path = require('path');

// Directorio de subidas LEGADO. Hoy las imágenes se guardan en la base de
// datos (tabla `media`) y se sirven por `GET /uploads/:folder/:file`; este
// directorio solo se usa como fallback para archivos viejos que sigan en disco
// (por ejemplo en desarrollo local).
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, '..', 'uploads');

// Ruta pública con la que se sirven los archivos (coincide con el static de app.js).
const PUBLIC_UPLOAD_PATH = process.env.PUBLIC_UPLOAD_PATH || '/uploads';

const MEDIA_FOLDERS = ['avatars', 'banners', 'club-avatars', 'club-covers', 'club-posts'];

// Máximo del archivo crudo. El transporte es base64 dentro de un JSON, por lo
// que se mantiene por debajo del límite global de express.json (4 MB).
const MAX_AVATAR_BYTES = Number(process.env.AVATAR_MAX_BYTES) || 1024 * 1024;
const MAX_BANNER_BYTES = Number(process.env.BANNER_MAX_BYTES) || 2 * 1024 * 1024;

module.exports = {
  UPLOAD_DIR,
  PUBLIC_UPLOAD_PATH,
  MEDIA_FOLDERS,
  MAX_AVATAR_BYTES,
  MAX_BANNER_BYTES
};
