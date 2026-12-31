// ============================================
// SERVICIO DE EMAIL (Resend)
// ============================================
// Envía correos transaccionales mediante Resend. Es best-effort: si falta
// configuración o el proveedor falla, se loguea y se sigue (nunca rompe el
// flujo que lo invoca, típicamente el webhook de pago).
//
// Configuración (.env):
//   RESEND_API_KEY    API key de Resend (re_...)
//   EMAIL_FROM        Remitente, con dominio verificado. Ej:
//                     "Ryoiki <premium@ryoiki.com.ar>"
//   EMAIL_REPLY_TO    Opcional: dirección de respuesta.

const logger = require('../utils/logger');

let resendClient = null;
let resendLoadFailed = false;

function getApiKey() {
  return (process.env.RESEND_API_KEY || '').trim();
}

function getFrom() {
  return (process.env.EMAIL_FROM || '').trim();
}

function getReplyTo() {
  return (process.env.EMAIL_REPLY_TO || '').trim();
}

function isEmailConfigured() {
  return Boolean(getApiKey() && getFrom());
}

function getResendClient() {
  if (resendClient) return resendClient;
  const apiKey = getApiKey();
  if (!apiKey || resendLoadFailed) return null;

  try {
    // Carga perezosa: solo se requiere el SDK cuando realmente hay que enviar.
    const { Resend } = require('resend');
    resendClient = new Resend(apiKey);
    return resendClient;
  } catch (error) {
    resendLoadFailed = true;
    logger.warn('⚠️ No se pudo cargar el SDK de Resend:', error.message);
    return null;
  }
}

async function sendEmail({ to, subject, html, idempotencyKey } = {}) {
  if (!isEmailConfigured()) {
    logger.debug('✉️ Email omitido: Resend no está configurado (RESEND_API_KEY/EMAIL_FROM).');
    return { skipped: true };
  }

  if (!to || !subject || !html) {
    logger.warn('⚠️ Email omitido: faltan destinatario, asunto o cuerpo.');
    return { skipped: true, reason: 'INVALID_PAYLOAD' };
  }

  const client = getResendClient();
  if (!client) return { skipped: true, reason: 'SDK_UNAVAILABLE' };

  const payload = {
    from: getFrom(),
    to: Array.isArray(to) ? to : [to],
    subject,
    html
  };
  const replyTo = getReplyTo();
  if (replyTo) payload.reply_to = replyTo;

  const options = idempotencyKey ? { idempotencyKey } : undefined;

  try {
    const { data, error } = await client.emails.send(payload, options);
    if (error) {
      logger.warn('⚠️ Resend rechazó el envío de email:', error.message || error);
      return { error: error.message || 'RESEND_ERROR' };
    }
    logger.info(`✉️ Email enviado (${subject}) id=${data?.id || 'n/a'}`);
    return { id: data?.id || null };
  } catch (error) {
    logger.warn('⚠️ No se pudo enviar el email:', error.message);
    return { error: error.message || 'EMAIL_SEND_FAILED' };
  }
}

// Solo para tests: fuerza a recrear el cliente en el próximo envío.
function resetClient() {
  resendClient = null;
  resendLoadFailed = false;
}

module.exports = {
  sendEmail,
  isEmailConfigured,
  getFrom,
  getReplyTo,
  resetClient
};
