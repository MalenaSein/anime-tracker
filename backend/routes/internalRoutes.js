const crypto = require('crypto');
const express = require('express');
const router = express.Router();
const { runScheduledNotifications } = require('../jobs/notificationScheduler');
const { runMetadataEnrichment } = require('../jobs/metadataScheduler');
const { runBillingReminders } = require('../jobs/billingEmailScheduler');
const logger = require('../utils/logger');

// ============================================
// RUTAS INTERNAS (para cron externo)
// ============================================
// El scheduler vive en el proceso (node-cron). En hosts que suspenden el
// servicio por inactividad (p. ej. Render free), el cron no corre mientras
// duerme. Estos endpoints permiten dispararlo desde un cron externo, que de
// paso mantiene despierto al servicio.

function getInternalSecret() {
  return process.env.INTERNAL_CRON_SECRET || '';
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function requireInternalToken(req, res, next) {
  const secret = getInternalSecret();
  if (!secret) {
    return res.status(503).json({ error: 'Endpoint interno deshabilitado' });
  }
  const provided = req.get('x-internal-token') || req.query.token;
  if (!provided || !safeEqual(provided, secret)) {
    return res.status(401).json({ error: 'No autorizado' });
  }
  return next();
}

// POST /api/internal/run-scheduler
// Ejecuta una pasada del scheduler de notificaciones y del enriquecimiento
// de metadatos. Es idempotente: schedule_notifications evita reenviar
// notificaciones y los reintentos de metadatos usan metadata_retry_at.
router.post('/run-scheduler', requireInternalToken, async (req, res) => {
  try {
    await runScheduledNotifications();
    await runMetadataEnrichment();
    await runBillingReminders();
    res.json({ ok: true });
  } catch (error) {
    logger.error('❌ Error ejecutando el scheduler vía endpoint interno:', error);
    res.status(500).json({ error: 'Error ejecutando el scheduler' });
  }
});

module.exports = router;
