// ============================================
// CORREOS DE SUSCRIPCIÓN
// ============================================
// Decide y envía los correos transaccionales de Premium a partir de las
// transiciones de estado de la suscripción. Es best-effort: nunca lanza hacia
// el webhook; registra el envío en `email_events` para no duplicar.

const db = require('../config/database');
const { sendEmail, isEmailConfigured } = require('./emailService');
const templates = require('./emailTemplates');
const { getUserLanguage } = require('./notificationService');
const logger = require('../utils/logger');

const DEFAULT_PLAN_NAME = 'Premium';

// Transiciones que ameritan un correo.
function decideEmailType({ previousStatus, status, reason } = {}) {
  // Las renovaciones se marcan explícitamente desde el proveedor (cobro
  // recurrente), no por cambio de estado (que sigue siendo "active").
  if (reason === 'renewal') return 'renewal';
  if (status === 'past_due') return 'paymentFailed';
  if (status === 'canceled') {
    return previousStatus && previousStatus !== 'canceled' ? 'canceled' : null;
  }
  if (status === 'active' || status === 'trialing') {
    if (!previousStatus || previousStatus === 'canceled' || previousStatus === 'past_due') {
      return 'activated';
    }
  }
  return null;
}

function periodToken(expiresAt) {
  if (!expiresAt) return 'na';
  const date = expiresAt instanceof Date ? expiresAt : new Date(expiresAt);
  return Number.isNaN(date.getTime()) ? 'na' : date.toISOString().slice(0, 10);
}

function dedupeKey(type, { provider, providerSubscriptionId, expiresAt } = {}) {
  const p = provider || 'unknown';
  const s = providerSubscriptionId || 'na';
  if (type === 'activated' || type === 'canceled') return `${type}:${p}:${s}`;
  return `${type}:${p}:${s}:${periodToken(expiresAt)}`;
}

async function loadRecipient(userId) {
  const [rows] = await db.query(
    'SELECT username, email FROM usuarios WHERE id = ? LIMIT 1',
    [userId]
  );
  const row = rows[0];
  if (!row || !row.email) return null;

  let language = 'es';
  try {
    language = await getUserLanguage(userId);
  } catch {
    // best-effort: cae al idioma por defecto.
  }
  return { email: row.email, username: row.username || '', language };
}

async function resolvePlanName(planId) {
  if (planId) {
    try {
      const [rows] = await db.query('SELECT nombre FROM plans WHERE id = ? LIMIT 1', [planId]);
      if (rows[0]?.nombre) return rows[0].nombre;
    } catch {
      // best-effort
    }
  }
  return DEFAULT_PLAN_NAME;
}

// Reserva atómica del envío (UNIQUE en dedupe_key). Devuelve false si ya se envió.
async function claimEmail(key, meta) {
  try {
    const [result] = await db.query(
      `INSERT INTO email_events (user_id, type, provider, provider_subscription_id, dedupe_key)
       VALUES (?, ?, ?, ?, ?)`,
      [meta.userId ?? null, meta.type, meta.provider ?? null, meta.providerSubscriptionId ?? null, key]
    );
    return Boolean(result?.affectedRows);
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return false;
    throw error;
  }
}

// Libera la reserva si el envío falló, para permitir un reintento posterior.
async function releaseClaim(key) {
  try {
    await db.query('DELETE FROM email_events WHERE dedupe_key = ?', [key]);
  } catch {
    // best-effort
  }
}

async function dispatch({ type, key, userId, provider, providerSubscriptionId, build }) {
  if (!isEmailConfigured()) return { skipped: true, reason: 'NOT_CONFIGURED' };
  if (!userId) return { skipped: true, reason: 'NO_USER' };

  const recipient = await loadRecipient(userId);
  if (!recipient) {
    logger.warn(`⚠️ Email "${type}" omitido: el usuario ${userId} no tiene email.`);
    return { skipped: true, reason: 'NO_RECIPIENT' };
  }

  const claimed = await claimEmail(key, { userId, type, provider, providerSubscriptionId });
  if (!claimed) return { skipped: true, reason: 'DUPLICATE' };

  let email;
  try {
    email = build(recipient);
  } catch (error) {
    await releaseClaim(key);
    logger.warn(`⚠️ No se pudo armar el email "${type}":`, error.message);
    return { error: error.message };
  }

  const result = await sendEmail({
    to: recipient.email,
    subject: email.subject,
    html: email.html,
    idempotencyKey: key
  });

  if (result?.error || result?.skipped) {
    await releaseClaim(key);
    return { error: result?.error || 'EMAIL_NOT_SENT' };
  }
  return { sent: true, id: result?.id || null };
}

async function sendSubscriptionActivated(userId, options = {}) {
  const plan = await resolvePlanName(options.planId);
  return dispatch({
    type: 'activated',
    key: dedupeKey('activated', options),
    userId,
    provider: options.provider,
    providerSubscriptionId: options.providerSubscriptionId,
    build: (r) => templates.activatedEmail({
      lang: r.language, username: r.username, plan, expiresAt: options.expiresAt
    })
  });
}

async function sendRenewal(userId, options = {}) {
  const plan = await resolvePlanName(options.planId);
  return dispatch({
    type: 'renewal',
    key: dedupeKey('renewal', options),
    userId,
    provider: options.provider,
    providerSubscriptionId: options.providerSubscriptionId,
    build: (r) => templates.renewalEmail({
      lang: r.language, username: r.username, plan, expiresAt: options.expiresAt
    })
  });
}

async function sendPaymentFailed(userId, options = {}) {
  const plan = await resolvePlanName(options.planId);
  return dispatch({
    type: 'paymentFailed',
    key: dedupeKey('paymentFailed', options),
    userId,
    provider: options.provider,
    providerSubscriptionId: options.providerSubscriptionId,
    build: (r) => templates.paymentFailedEmail({
      lang: r.language, username: r.username, plan, expiresAt: options.expiresAt
    })
  });
}

async function sendSubscriptionCanceled(userId, options = {}) {
  const plan = await resolvePlanName(options.planId);
  return dispatch({
    type: 'canceled',
    key: dedupeKey('canceled', options),
    userId,
    provider: options.provider,
    providerSubscriptionId: options.providerSubscriptionId,
    build: (r) => templates.canceledEmail({
      lang: r.language, username: r.username, plan, expiresAt: options.expiresAt
    })
  });
}

async function sendRenewalReminder(userId, options = {}) {
  const plan = await resolvePlanName(options.planId);
  return dispatch({
    type: 'renewalReminder',
    key: dedupeKey('renewalReminder', options),
    userId,
    provider: options.provider,
    providerSubscriptionId: options.providerSubscriptionId,
    build: (r) => templates.renewalReminderEmail({
      lang: r.language, username: r.username, plan, expiresAt: options.expiresAt
    })
  });
}

// Punto de entrada para las transiciones devueltas por los proveedores de pago.
async function handleTransition(transition) {
  if (!isEmailConfigured()) return { skipped: true, reason: 'NOT_CONFIGURED' };
  if (!transition || !transition.userId) return { skipped: true, reason: 'NO_USER' };

  const type = decideEmailType(transition);
  if (!type) return { skipped: true, reason: 'NO_OP' };

  const options = {
    provider: transition.provider,
    providerSubscriptionId: transition.providerSubscriptionId,
    planId: transition.planId,
    expiresAt: transition.currentPeriodEnd
  };

  switch (type) {
    case 'renewal':
      return sendRenewal(transition.userId, options);
    case 'paymentFailed':
      return sendPaymentFailed(transition.userId, options);
    case 'canceled':
      return sendSubscriptionCanceled(transition.userId, options);
    default:
      return sendSubscriptionActivated(transition.userId, options);
  }
}

module.exports = {
  decideEmailType,
  dedupeKey,
  handleTransition,
  sendSubscriptionActivated,
  sendRenewal,
  sendPaymentFailed,
  sendSubscriptionCanceled,
  sendRenewalReminder
};
