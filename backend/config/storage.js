const fs = require('fs');
const path = require('path');

// Directorio de subidas. En Render conviene apuntar UPLOAD_DIR a un disco
// persistente montado; si no, los archivos se pierden en cada redeploy.
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, '..', 'uploads');
const AVATAR_DIR = path.join(UPLOAD_DIR, 'avatars');

// Ruta pública con la que se sirven los archivos (coincide con el static de app.js).
const PUBLIC_UPLOAD_PATH = process.env.PUBLIC_UPLOAD_PATH || '/uploads';

// Máximo del archivo crudo. El transporte es base64 dentro de un JSON, por lo
// que se mantiene por debajo del límite global de 2 MB de express.json.
const MAX_AVATAR_BYTES = Number(process.env.AVATAR_MAX_BYTES) || 1024 * 1024;

function ensureUploadDirs() {
  fs.mkdirSync(AVATAR_DIR, { recursive: true });
}

module.exports = {
  UPLOAD_DIR,
  AVATAR_DIR,
  PUBLIC_UPLOAD_PATH,
  MAX_AVATAR_BYTES,
  ensureUploadDirs
};
