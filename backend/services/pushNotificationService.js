// ============================================
// SISTEMA DE NOTIFICACIONES PUSH PWA
// ============================================
// Este archivo reemplaza emailService.js
// Usa Web Push API en vez de SMTP

const webpush = require('web-push');
const db = require('../config/database');
const logger = require('../utils/logger');

// ============================================
// CONFIGURACIÓN DE WEB PUSH
// ============================================

// Generar VAPID keys (una sola vez):
// npx web-push generate-vapid-keys
// Guardar en .env:
// VAPID_PUBLIC_KEY=...
// VAPID_PRIVATE_KEY=...
// VAPID_EMAIL=mailto:tu@email.com

const pushConfigured = Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);

if (!pushConfigured) {
  logger.warn('⚠️ VAPID keys no configuradas. Las notificaciones push no funcionarán.');
  logger.warn('   Ejecuta: npx web-push generate-vapid-keys');
} else {
  webpush.setVapidDetails(
    process.env.VAPID_EMAIL || 'mailto:admin@animetracker.com',
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
  );
  logger.info('✅ Web Push configurado correctamente');
}

// ============================================
// VALIDACIÓN DE SUSCRIPCIÓN
// ============================================
function isValidPushEndpoint(endpoint) {
  if (typeof endpoint !== 'string') return false;
  const value = endpoint.trim();
  if (!value || value.length > 500) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:';
  } catch {
    return false;
  }
}

function normalizeSubscription(subscription) {
  if (!subscription || typeof subscription !== 'object') return null;
  const { endpoint, keys } = subscription;
  if (!isValidPushEndpoint(endpoint)) return null;
  if (!keys || typeof keys.p256dh !== 'string' || !keys.p256dh
    || typeof keys.auth !== 'string' || !keys.auth) {
    return null;
  }
  return {
    endpoint: endpoint.trim(),
    keys: { p256dh: keys.p256dh, auth: keys.auth }
  };
}

// ============================================
// GUARDAR SUSCRIPCIÓN DE USUARIO
// ============================================
const saveSubscription = async (userId, subscription) => {
  const normalized = normalizeSubscription(subscription);
  if (!normalized) {
    const error = new Error('Suscripción push inválida');
    error.statusCode = 400;
    error.code = 'INVALID_SUBSCRIPTION';
    throw error;
  }

  try {
    // Unicidad por (user_id, endpoint): dos usuarios pueden coexistir con el
    // mismo endpoint sin apropiarse de la suscripción del otro.
    await db.query(
      `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, created_at)
       VALUES (?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE
         p256dh = VALUES(p256dh),
         auth = VALUES(auth),
         updated_at = NOW()`,
      [
        userId,
        normalized.endpoint,
        normalized.keys.p256dh,
        normalized.keys.auth
      ]
    );
    logger.debug('Suscripción push guardada (usuario %d)', userId);
    return true;
  } catch (error) {
    logger.error('❌ Error guardando suscripción:', error);
    throw error;
  }
};

async function sendPayloadToSubscriptions(subscriptions, payload, label) {
  let successCount = 0;
  let errorCount = 0;

  for (const sub of subscriptions) {
    try {
      const pushSubscription = {
        endpoint: sub.endpoint,
        keys: {
          p256dh: sub.p256dh,
          auth: sub.auth
        }
      };

      await webpush.sendNotification(pushSubscription, payload);
      successCount++;
      logger.info(`✅ Notificación enviada: ${label}`);

    } catch (error) {
      errorCount++;
      logger.error('❌ Error enviando notificación:', error.message);

      // Si la suscripción expiró, eliminarla
      if (error.statusCode === 410 || error.statusCode === 404) {
        await db.query('DELETE FROM push_subscriptions WHERE id = ?', [sub.id]);
        logger.info('🗑️ Suscripción expirada eliminada');
      }
    }
  }

  logger.info(`📊 Notificaciones: ${successCount} enviadas, ${errorCount} fallidas`);
  return successCount > 0;
}

// ============================================
// ENVIAR NOTIFICACIÓN GENÉRICA A UN USUARIO
// ============================================
const sendPushToUser = async (userId, notification = {}) => {
  try {
    if (!pushConfigured) {
      logger.warn('⚠️ Push no enviado: VAPID_PUBLIC_KEY/PRIVATE_KEY no están configuradas.');
      return false;
    }

    const [subscriptions] = await db.query(
      'SELECT * FROM push_subscriptions WHERE user_id = ?',
      [userId]
    );

    if (subscriptions.length === 0) {
      logger.warn('⚠️ Push no enviado: el usuario %d no tiene suscripciones push registradas.', userId);
      return false;
    }

    const payload = JSON.stringify({
      title: notification.title || '🔔 Anime Tracker',
      body: notification.body || '',
      tag: notification.tag || `anime-tracker-${Date.now()}`,
      data: {
        ...(notification.data || {}),
        targetUrl: notification.targetUrl || null,
        fallbackUrl: notification.fallbackUrl || notification.targetUrl || null
      },
      actions: notification.actions || [
        { action: 'open', title: 'Ver' },
        { action: 'dismiss', title: 'Cerrar' }
      ]
    });

    return await sendPayloadToSubscriptions(subscriptions, payload, notification.title || 'general');
  } catch (error) {
    logger.error('❌ Error en sendPushToUser:', error.message);
    return false;
  }
};

// ============================================
// ENVIAR NOTIFICACIÓN DE EPISODIO
// ============================================
const sendEpisodeNotification = async (userEmail, animeName, episodeTime, meta = {}) => {
  try {
    // Buscar suscripciones del usuario
    const [user] = await db.query(
      'SELECT id FROM usuarios WHERE email = ?',
      [userEmail]
    );
    
    if (user.length === 0) {
      logger.warn('Usuario no encontrado para notificación de episodio');
      return false;
    }

    // Payload de la notificación.
    // No enviamos icon/badge porque el Service Worker ya los resuelve
    // usando el base path correcto del deploy.
    return await sendPushToUser(user[0].id, {
      title: '🎬 Nuevo episodio!',
      body: `${animeName} - ${episodeTime}`,
      tag: `anime-${animeName}`,
      data: {
        anime: animeName,
        time: episodeTime,
        animeId: meta.animeId || null,
        service: meta.service || null
      },
      targetUrl: meta.targetUrl || null,
      fallbackUrl: meta.fallbackUrl || null,
      actions: [
        { action: 'open', title: meta.service ? `Ver en ${meta.service}` : 'Ver ahora' },
        { action: 'dismiss', title: 'Cerrar' }
      ]
    });

  } catch (error) {
    logger.error('❌ Error en sendEpisodeNotification:', error);
    return false;
  }
};

module.exports = {
  sendEpisodeNotification,
  sendPushToUser,
  saveSubscription,
  isValidPushEndpoint,
  normalizeSubscription,
  isPushConfigured: () => pushConfigured
};
