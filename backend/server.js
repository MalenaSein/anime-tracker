require('dotenv').config();

const { app, dbState, missingEnv, DB_RETRY_MS } = require('./app');
const initDatabase = require('./initDatabase');
const { scheduleNotifications } = require('./jobs/notificationScheduler');
const { scheduleMetadataEnrichment } = require('./jobs/metadataScheduler');
const { scheduleBillingEmails } = require('./jobs/billingEmailScheduler');
const logger = require('./utils/logger');

// JWT_SECRET solo es necesario para los usuarios legacy (token propio).
// Si falta, Firebase sigue funcionando y la app no se cae al arrancar.
if (!process.env.JWT_SECRET) {
  logger.warn('⚠️ JWT_SECRET no configurado. La autenticación JWT legacy quedará deshabilitada.');
}

// ============================================
// INICIAR EL SERVIDOR
// ============================================
const PORT = process.env.PORT || 3001;

function describeDbError(error) {
  if (error.code === 'ENOTFOUND') {
    return `DB_HOST "${process.env.DB_HOST}" no existe en DNS (ENOTFOUND). ` +
      'El servicio de MySQL/Aiven probablemente fue eliminado o cambió de host; actualizá DB_HOST en Render.';
  }
  return error.message;
}

async function initializeDatabase() {
  if (missingEnv.length > 0) {
    dbState.lastError = `Faltan variables de entorno: ${missingEnv.join(', ')}`;
    return;
  }

  if (dbState.initializing) return;
  dbState.initializing = true;
  dbState.attempts += 1;
  dbState.lastAttemptAt = new Date().toISOString();

  try {
    await initDatabase();
    dbState.ready = true;
    dbState.lastError = null;
    scheduleNotifications();
    scheduleMetadataEnrichment();
    scheduleBillingEmails();
  } catch (error) {
    dbState.ready = false;
    dbState.lastError = describeDbError(error);

    logger.error(`❌ No se pudo inicializar la base de datos (intento ${dbState.attempts}):`);
    logger.error(`   ${dbState.lastError}`);
    logger.error(`   Reintentando en ${Math.round(DB_RETRY_MS / 1000)}s. El servidor HTTP sigue activo.`);

    setTimeout(initializeDatabase, DB_RETRY_MS).unref?.();
  } finally {
    dbState.initializing = false;
  }
}

function startServer() {
  app.listen(PORT, () => {
    logger.info('');
    logger.info('╔═══════════════════════════════════════╗');
    logger.info('🚀 Servidor corriendo en puerto', PORT);
    logger.info('🔗 URL:', `http://localhost:${PORT}`);
    logger.info('📧 Sistema de notificaciones: se activa cuando la DB esté lista');
    logger.info('╚═══════════════════════════════════════╝');
    logger.info('');
  });

  initializeDatabase();
}

startServer();
