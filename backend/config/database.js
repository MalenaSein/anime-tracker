const mysql = require('mysql2');
const logger = require('../utils/logger');
require('dotenv').config();

// Aiven SIEMPRE requiere SSL
const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  port: process.env.DB_PORT || 3306,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  connectTimeout: 10000,
  ssl: {
    // Por defecto no validamos el certificado para mantener compatibilidad
    // con proveedores que usan CAs propias (Aiven, PlanetScale, etc.).
    // Para exigir validación estricta: DB_SSL_STRICT=true
    rejectUnauthorized: process.env.DB_SSL_STRICT === 'true'
  }
});

const promisePool = pool.promise();

// Aviso: en producción conviene validar el certificado del servidor.
if (
  process.env.NODE_ENV === 'production' &&
  process.env.DB_HOST &&
  process.env.DB_SSL_STRICT !== 'true'
) {
  logger.warn('⚠️ DB_SSL_STRICT no está activado: la conexión a la base de datos no valida el certificado TLS. Definí DB_SSL_STRICT=true en producción.');
}

// Probamos la conexión
if (process.env.DB_HOST) {
  promisePool.query('SELECT 1')
    .then(() => {
      logger.info('✅ Conectado a MySQL exitosamente');
    })
    .catch((err) => {
      logger.error(`❌ Error conectando a MySQL (${process.env.DB_HOST}:${process.env.DB_PORT || 3306}):`, err.message);
      if (err.code === 'ENOTFOUND') {
        logger.error('💡 El host de la base de datos no existe. Verificá que el servicio siga activo y actualizá DB_HOST.');
      } else {
        logger.error('💡 Verifica tus variables: DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME');
      }
    });
} else {
  logger.warn('⚠️ DB_HOST no configurado. El backend arrancará sin base de datos.');
}

module.exports = promisePool;