const cron = require('node-cron');
const { enrichAllMissingAnimes, SCHEDULER_BATCH_LIMIT } = require('../services/animeMetadataService');
const logger = require('../utils/logger');

const METADATA_CRON = process.env.METADATA_CRON || '* * * * *';

let isRunning = false;
let schedulerStarted = false;

async function runMetadataEnrichment({ limit = SCHEDULER_BATCH_LIMIT } = {}) {
  if (isRunning) {
    logger.debug('⏭️ El enriquecimiento de metadatos anterior aún no terminó; se omite esta pasada.');
    return { skipped: true };
  }

  isRunning = true;
  try {
    const result = await enrichAllMissingAnimes({ limit });
    if (result.updated > 0 || result.failed > 0) {
      logger.info(
        `🖼️ Metadatos: ${result.updated} actualizado(s), ${result.failed} fallido(s), ` +
        `${result.remaining} pendiente(s), ${result.scheduledRetries} reintento(s) programado(s)`
      );
    }
    return result;
  } catch (error) {
    logger.error('❌ Error completando metadatos:', error.message);
    throw error;
  } finally {
    isRunning = false;
  }
}

function scheduleMetadataEnrichment() {
  if (schedulerStarted) return true;

  cron.schedule(METADATA_CRON, async () => {
    try {
      await runMetadataEnrichment();
    } catch {
      // El error ya quedó logueado; la próxima pasada reintenta.
    }
  });

  schedulerStarted = true;
  logger.info(`🖼️ Scheduler de metadatos iniciado (${METADATA_CRON})`);
  return true;
}

function isMetadataSchedulerRunning() {
  return schedulerStarted;
}

module.exports = {
  runMetadataEnrichment,
  scheduleMetadataEnrichment,
  isMetadataSchedulerRunning
};
