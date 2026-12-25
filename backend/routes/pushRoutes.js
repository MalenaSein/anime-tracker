const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const { saveSubscription, normalizeSubscription } = require('../services/pushNotificationService');
const { sendDbErrorOr500 } = require('../utils/dbErrors');
const logger = require('../utils/logger');

// ============================================
// RUTAS PARA NOTIFICACIONES PUSH
// ============================================

// POST /api/push/subscribe
// Guardar suscripción push del usuario
router.post('/subscribe', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;

    if (!normalizeSubscription(req.body)) {
      return res.status(400).json({ error: 'Suscripción push inválida' });
    }

    logger.debug('Nueva suscripción push (usuario %d)', userId);

    await saveSubscription(userId, req.body);

    res.json({
      message: 'Suscripción guardada exitosamente',
      success: true
    });

  } catch (error) {
    if (error.statusCode && error.statusCode < 500) {
      return res.status(error.statusCode).json({ error: error.message, code: error.code });
    }
    logger.error('❌ Error guardando suscripción:', error);
    return sendDbErrorOr500(res, error);
  }
});

// DELETE /api/push/unsubscribe
// Eliminar suscripción push del usuario
router.delete('/unsubscribe', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    const { endpoint } = req.body;

    if (typeof endpoint !== 'string' || !endpoint) {
      return res.status(400).json({ error: 'Endpoint inválido' });
    }

    const db = require('../config/database');
    await db.query(
      'DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?',
      [userId, endpoint]
    );

    logger.debug('Suscripción push eliminada (usuario %d)', userId);

    res.json({ 
      message: 'Suscripción eliminada exitosamente',
      success: true 
    });

  } catch (error) {
    logger.error('❌ Error eliminando suscripción:', error);
    return sendDbErrorOr500(res, error);
  }
});

// GET /api/push/vapid-public-key
// Obtener clave pública VAPID (necesaria para el frontend)
router.get('/vapid-public-key', (req, res) => {
  res.json({ 
    publicKey: process.env.VAPID_PUBLIC_KEY 
  });
});

module.exports = router;