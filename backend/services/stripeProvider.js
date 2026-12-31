const crypto = require('crypto');
const fetch = require('node-fetch');
const db = require('../config/database');
const { serializeBillingPayload } = require('../utils/billingPayload');
const logger = require('../utils/logger');

const STRIPE_API = 'https://api.stripe.com/v1';

function providerError(message, statusCode, code) {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  return error;
}

function getAppBaseUrl() {
  return (process.env.PUBLIC_APP_URL || 'https://ryoiki.com.ar').replace(/\/+$/, '');
}

function getConfig({ requireWebhookSecret = true } = {}) {
  if (process.env.BILLING_ENABLED !== 'true') {
    throw providerError('Los pagos todavía no están habilitados', 503, 'BILLING_DISABLED');
  }

  const secretKey = (process.env.STRIPE_SECRET_KEY || '').trim();
  const pricePremium = (process.env.STRIPE_PRICE_PREMIUM || '').trim();
  const webhookSecret = (process.env.STRIPE_WEBHOOK_SECRET || '').trim();

  if (!secretKey || !pricePremium || (requireWebhookSecret && !webhookSecret)) {
    throw providerError('Faltan variables de configuración de Stripe', 503, 'BILLING_NOT_CONFIGURED');
  }

  return {
    secretKey,
    webhookSecret,
    pricePremium,
    appBaseUrl: getAppBaseUrl()
  };
}

async function stripeRequest(config, path, { method = 'POST', params } = {}) {
  const options = {
    method,
    headers: {
      Authorization: `Bearer ${config.secretKey}`
    }
  };

  if (method !== 'GET') {
    options.headers['Content-Type'] = 'application/x-www-form-urlencoded';
    options.body = params ? params.toString() : '';
  }

  let response;
  try {
    response = await fetch(`${STRIPE_API}${path}`, options);
  } catch (error) {
    throw providerError('No se pudo conectar con el proveedor de pagos', 502, 'BILLING_PROVIDER_UNAVAILABLE');
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data?.error?.message || 'El proveedor de pagos rechazó la operación';
    throw providerError(message, 502, 'BILLING_PROVIDER_ERROR');
  }
  return data;
}

function mapStripeStatus(status) {
  if (status === 'active') return 'active';
  if (status === 'trialing') return 'trialing';
  if (status === 'canceled' || status === 'incomplete_expired') return 'canceled';
  return 'past_due';
}

function verifyStripeSignature(rawBody, signatureHeader, secret, toleranceSeconds = 300) {
  if (!rawBody || !signatureHeader || !secret) return false;

  let timestamp = null;
  const signatures = [];
  for (const part of String(signatureHeader).split(',')) {
    const [key, value] = part.split('=');
    if (key === 't') timestamp = Number(value);
    if (key === 'v1' && value) signatures.push(value);
  }

  if (!Number.isFinite(timestamp) || signatures.length === 0) return false;
  if (toleranceSeconds > 0 && Math.abs(Math.floor(Date.now() / 1000) - timestamp) > toleranceSeconds) {
    return false;
  }

  const payload = `${timestamp}.${Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody)}`;
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex');

  return signatures.some((signature) => {
    const a = Buffer.from(signature, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  });
}

async function createCheckoutSession(userId, options = {}) {
  const config = getConfig({ requireWebhookSecret: false });
  const params = new URLSearchParams();
  params.append('mode', 'subscription');
  params.append('success_url', `${config.appBaseUrl}/?billing=success`);
  params.append('cancel_url', `${config.appBaseUrl}/?billing=cancel`);
  params.append('client_reference_id', String(userId));
  params.append('metadata[user_id]', String(userId));
  params.append('subscription_data[metadata][user_id]', String(userId));
  params.append('line_items[0][price]', config.pricePremium);
  params.append('line_items[0][quantity]', '1');
  if (options.email) params.append('customer_email', options.email);

  const session = await stripeRequest(config, '/checkout/sessions', { params });
  if (!session?.url) {
    throw providerError('El proveedor de pagos no devolvió una URL de checkout', 502, 'BILLING_PROVIDER_ERROR');
  }
  return { url: session.url, id: session.id };
}

async function createPortalSession(userId) {
  const config = getConfig({ requireWebhookSecret: false });
  const [rows] = await db.query(
    `SELECT provider_customer_id
     FROM subscriptions
     WHERE user_id = ? AND provider = 'stripe' AND provider_customer_id IS NOT NULL
     ORDER BY id DESC
     LIMIT 1`,
    [userId]
  );
  if (rows.length === 0) {
    throw providerError('No hay una suscripción de pago asociada a tu cuenta', 400, 'NO_BILLING_CUSTOMER');
  }

  const params = new URLSearchParams();
  params.append('customer', rows[0].provider_customer_id);
  params.append('return_url', `${config.appBaseUrl}/?billing=portal`);

  const session = await stripeRequest(config, '/billing_portal/sessions', { params });
  if (!session?.url) {
    throw providerError('El proveedor de pagos no devolvió una URL del portal', 502, 'BILLING_PROVIDER_ERROR');
  }
  return { url: session.url };
}

// Reconciliación bajo demanda: si el webhook se perdió, consulta a Stripe el
// estado real de la suscripción del usuario y actualiza la tabla `subscriptions`
// (equivalente a `syncSubscription` de Mercado Pago).
async function syncSubscription(userId) {
  const reference = Number(userId);
  if (!Number.isInteger(reference) || reference <= 0) {
    return { synced: false, status: null };
  }

  const [rows] = await db.query(
    `SELECT provider_customer_id
     FROM subscriptions
     WHERE user_id = ? AND provider = 'stripe' AND provider_customer_id IS NOT NULL
     ORDER BY id DESC
     LIMIT 1`,
    [reference]
  );
  if (rows.length === 0) return { synced: false, status: null };

  const config = getConfig({ requireWebhookSecret: false });
  const params = new URLSearchParams();
  params.append('customer', rows[0].provider_customer_id);
  params.append('status', 'all');
  params.append('limit', '1');

  const list = await stripeRequest(config, `/subscriptions?${params.toString()}`, { method: 'GET' });
  const subscription = Array.isArray(list?.data) ? list.data[0] : null;
  if (!subscription) return { synced: false, status: null };

  const status = mapStripeStatus(subscription.status);
  if (status !== 'active' && status !== 'trialing') return { synced: false, status };

  const transition = await upsertSubscription(db, subscription, reference);
  dispatchTransitions(transition ? [transition] : []);
  return { synced: true, status };
}


async function getPremiumPlanId(connection) {
  const [plans] = await connection.query("SELECT id FROM plans WHERE code = 'premium' LIMIT 1");
  if (plans.length === 0) {
    throw providerError('El plan Premium no está configurado', 500, 'PLAN_MISSING');
  }
  return plans[0].id;
}

function getSubscriptionUserId(subscription, fallbackUserId) {
  const metadataUser = Number(subscription?.metadata?.user_id);
  if (Number.isInteger(metadataUser) && metadataUser > 0) return metadataUser;
  const fallback = Number(fallbackUserId);
  if (Number.isInteger(fallback) && fallback > 0) return fallback;
  return null;
}

async function upsertSubscription(connection, subscription, fallbackUserId) {
  if (!subscription?.id) return null;

  const [existing] = await connection.query(
    `SELECT id, user_id, status FROM subscriptions
     WHERE provider = 'stripe' AND provider_subscription_id = ?
     LIMIT 1`,
    [subscription.id]
  );

  const previousStatus = existing[0]?.status || null;
  const userId = existing[0]?.user_id || getSubscriptionUserId(subscription, fallbackUserId);
  if (!userId) {
    logger.warn(`⚠️ Webhook de Stripe sin usuario asociado para suscripción ${subscription.id}`);
    return null;
  }

  // Validar que el usuario exista antes de insertar (la FK fallaría si no).
  const [userRows] = await connection.query('SELECT id FROM usuarios WHERE id = ? LIMIT 1', [userId]);
  if (userRows.length === 0) {
    logger.warn(`⚠️ Webhook de Stripe con usuario inexistente ${userId} para suscripción ${subscription.id}`);
    return null;
  }

  const planId = await getPremiumPlanId(connection);
  const status = mapStripeStatus(subscription.status);
  const periodEnd = subscription.current_period_end
    ? new Date(subscription.current_period_end * 1000)
    : null;
  const customerId = typeof subscription.customer === 'string'
    ? subscription.customer
    : subscription.customer?.id || null;

  // Upsert atómico respaldado por UNIQUE (provider, provider_subscription_id).
  // En el UPDATE no se reasigna user_id.
  await connection.query(
    `INSERT INTO subscriptions
       (user_id, plan_id, status, provider, provider_subscription_id, provider_customer_id, current_period_end)
     VALUES (?, ?, ?, 'stripe', ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       plan_id = VALUES(plan_id),
       status = VALUES(status),
       provider_customer_id = VALUES(provider_customer_id),
       current_period_end = VALUES(current_period_end),
       updated_at = CURRENT_TIMESTAMP`,
    [userId, planId, status, subscription.id, customerId, periodEnd]
  );

  return {
    userId,
    provider: 'stripe',
    providerSubscriptionId: String(subscription.id),
    planId,
    previousStatus,
    status,
    currentPeriodEnd: periodEnd
  };
}

// Procesa un evento del webhook y devuelve las transiciones de suscripción que
// puedan ameritar un correo (vacío si nada cambió).
async function processWebhookEvent(connection, event, config) {
  const object = event.data?.object || {};

  if (event.type === 'checkout.session.completed') {
    const subscriptionId = typeof object.subscription === 'string'
      ? object.subscription
      : object.subscription?.id;
    if (!subscriptionId) return [];
    const subscription = await stripeRequest(config, `/subscriptions/${subscriptionId}`, { method: 'GET' });
    const transition = await upsertSubscription(connection, subscription, object.client_reference_id);
    return transition ? [transition] : [];
  }

  if (event.type === 'customer.subscription.created'
    || event.type === 'customer.subscription.updated'
    || event.type === 'customer.subscription.deleted') {
    const transition = await upsertSubscription(connection, object);
    return transition ? [transition] : [];
  }

  if (event.type === 'invoice.paid' || event.type === 'invoice.payment_succeeded') {
    const subscriptionId = typeof object.subscription === 'string'
      ? object.subscription
      : object.subscription?.id || object.parent?.subscription_details?.subscription;
    if (!subscriptionId) return [];
    const subscription = await stripeRequest(config, `/subscriptions/${subscriptionId}`, { method: 'GET' });
    const transition = await upsertSubscription(connection, subscription, object.client_reference_id);
    // Solo avisamos de renovación en cobros de ciclo; la primera alta ya se
    // notifica desde checkout.session.completed / customer.subscription.created.
    if (transition && object.billing_reason === 'subscription_cycle') {
      transition.reason = 'renewal';
      return [transition];
    }
    return [];
  }

  if (event.type === 'invoice.payment_failed') {
    const subscriptionId = typeof object.subscription === 'string'
      ? object.subscription
      : object.subscription?.id || object.parent?.subscription_details?.subscription;
    if (!subscriptionId) return [];

    await connection.query(
      `UPDATE subscriptions SET status = 'past_due', updated_at = CURRENT_TIMESTAMP
       WHERE provider = 'stripe' AND provider_subscription_id = ?`,
      [subscriptionId]
    );

    const [rows] = await connection.query(
      `SELECT user_id, plan_id, current_period_end FROM subscriptions
       WHERE provider = 'stripe' AND provider_subscription_id = ?
       LIMIT 1`,
      [subscriptionId]
    );
    if (!rows[0]) return [];

    return [{
      userId: rows[0].user_id,
      provider: 'stripe',
      providerSubscriptionId: String(subscriptionId),
      planId: rows[0].plan_id,
      previousStatus: 'active',
      status: 'past_due',
      currentPeriodEnd: rows[0].current_period_end
    }];
  }

  return [];
}

// Envía los correos derivados de las transiciones, fuera de la transacción y
// sin bloquear la respuesta del webhook. Es best-effort.
function dispatchTransitions(transitions) {
  if (!Array.isArray(transitions) || transitions.length === 0) return;

  let handleTransition;
  try {
    ({ handleTransition } = require('./billingEmails'));
  } catch (error) {
    logger.warn('⚠️ No se pudo cargar el servicio de correos:', error.message);
    return;
  }

  for (const transition of transitions) {
    Promise.resolve()
      .then(() => handleTransition(transition))
      .catch((error) => logger.warn('⚠️ No se pudo enviar el correo de suscripción:', error.message));
  }
}

async function handleWebhook(req) {
  const config = getConfig({ requireWebhookSecret: true });
  const rawBody = req.rawBody || (Buffer.isBuffer(req.body) ? req.body : null);
  if (!rawBody) {
    throw providerError('No se recibió el cuerpo original del webhook', 400, 'INVALID_WEBHOOK_BODY');
  }

  const signature = req.headers['stripe-signature'];
  if (!verifyStripeSignature(rawBody, signature, config.webhookSecret)) {
    throw providerError('Firma de webhook inválida', 400, 'INVALID_SIGNATURE');
  }

  let event;
  try {
    event = JSON.parse(rawBody.toString('utf8'));
  } catch {
    throw providerError('Webhook inválido', 400, 'INVALID_WEBHOOK_BODY');
  }

  if (!event?.id || !event?.type) {
    throw providerError('Webhook inválido', 400, 'INVALID_WEBHOOK_BODY');
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    const [existingEvents] = await connection.query(
      `SELECT id FROM billing_events WHERE provider = 'stripe' AND event_id = ? LIMIT 1`,
      [event.id]
    );
    if (existingEvents.length > 0) {
      await connection.rollback();
      return { received: true, duplicate: true };
    }

    await connection.query(
      `INSERT INTO billing_events (provider, event_id, type, payload)
       VALUES ('stripe', ?, ?, ?)`,
      [event.id, event.type, serializeBillingPayload(event)]
    );

    const transitions = await processWebhookEvent(connection, event, config);
    await connection.commit();
    dispatchTransitions(transitions);
    return { received: true, duplicate: false };
  } catch (error) {
    await connection.rollback().catch(() => {});
    if (error.code === 'ER_DUP_ENTRY') {
      return { received: true, duplicate: true };
    }
    throw error;
  } finally {
    connection.release();
  }
}

function isBillingConfigured() {
  try {
    getConfig({ requireWebhookSecret: true });
    return true;
  } catch {
    return false;
  }
}

module.exports = {
  createCheckoutSession,
  createPortalSession,
  syncSubscription,
  handleWebhook,
  upsertSubscription,
  verifyStripeSignature,
  mapStripeStatus,
  isBillingConfigured
};
