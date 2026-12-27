const crypto = require('crypto');
const express = require('express');
const router = express.Router();
const { runScheduledNotifications } = require('../jobs/notificationScheduler');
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
// Ejecuta una pasada del scheduler de notificaciones. Idempotente: la tabla
// schedule_notifications evita reenviar aunque lo llamen varias veces.
router.post('/run-scheduler', requireInternalToken, async (req, res) => {
  try {
    await runScheduledNotifications();
    res.json({ ok: true });
  } catch (error) {
    logger.error('❌ Error ejecutando el scheduler vía endpoint interno:', error);
    res.status(500).json({ error: 'Error ejecutando el scheduler' });
  }
});

module.exports = router;
