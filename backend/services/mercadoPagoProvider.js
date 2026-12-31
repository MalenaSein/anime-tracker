const crypto = require('crypto');
const fetch = require('node-fetch');
const db = require('../config/database');
const { serializeBillingPayload } = require('../utils/billingPayload');
const logger = require('../utils/logger');

const MP_API = 'https://api.mercadopago.com';

function providerError(message, statusCode, code) {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  return error;
}

function getAppBaseUrl() {
  return (process.env.PUBLIC_APP_URL || 'https://ryoiki.com.ar').replace(/\/+$/, '');
}

// URL pública del backend para autoregistrar el webhook de la suscripción.
// Si no está configurada, se usa la URL desde la que se creó el checkout
// (la del backend público) y, si tampoco, Mercado Pago igual puede avisar
// mediante el webhook configurado en el panel de la aplicación.
function getWebhookUrl(fallbackBase) {
  const base = (process.env.PUBLIC_API_URL || fallbackBase || '').trim().replace(/\/+$/, '');
  return base ? `${base}/api/billing/webhook/mercadopago` : null;
}

function getConfig({ requireWebhookSecret = true } = {}) {
  if (process.env.BILLING_ENABLED !== 'true') {
    throw providerError('Los pagos todavía no están habilitados', 503, 'BILLING_DISABLED');
  }

  const accessToken = (process.env.MERCADOPAGO_ACCESS_TOKEN || '').trim();
  const webhookSecret = (process.env.MERCADOPAGO_WEBHOOK_SECRET || '').trim();
  if (!accessToken || (requireWebhookSecret && !webhookSecret)) {
    throw providerError('Faltan variables de configuración de Mercado Pago', 503, 'BILLING_NOT_CONFIGURED');
  }

  return {
    accessToken,
    webhookSecret,
    appBaseUrl: getAppBaseUrl()
  };
}

function isSandbox(config) {
  return process.env.MERCADOPAGO_SANDBOX === 'true' || config.accessToken.startsWith('TEST-');
}

function normalizeMercadoPagoCheckoutUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    url.searchParams.delete('activation');
    return url.toString();
  } catch {
    return rawUrl;
  }
}

async function mpRequest(config, path, { method = 'GET', body } = {}) {
  const options = {
    method,
    headers: {
      Authorization: `Bearer ${config.accessToken}`
    }
  };

  if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(`${MP_API}${path}`, options);
  } catch (error) {
    throw providerError('No se pudo conectar con Mercado Pago', 502, 'BILLING_PROVIDER_UNAVAILABLE');
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data?.message || data?.error || 'Mercado Pago rechazó la operación';
    throw providerError(message, 502, 'BILLING_PROVIDER_ERROR');
  }
  return data;
}

function mapMercadoPagoStatus(status) {
  const normalized = String(status || '').toLowerCase();
  if (normalized === 'authorized' || normalized === 'active') return 'active';
  if (normalized === 'cancelled' || normalized === 'canceled') return 'canceled';
  if (normalized === 'paused' || normalized === 'pending' || normalized === 'past_due') return 'past_due';
  return 'past_due';
}

function parseSignatureHeader(header) {
  let ts = null;
  const signatures = [];
  for (const part of String(header || '').split(',')) {
    const [key, value] = part.split('=');
    if (key === 'ts') ts = value;
    if (key === 'v1' && value) signatures.push(value);
  }
  return { ts, signatures };
}

function verifyMercadoPagoSignature({ xSignature, xRequestId, dataId, secret, toleranceSeconds = 300 } = {}) {
  if (!xSignature || !dataId || !secret) return false;
  const { ts, signatures } = parseSignatureHeader(xSignature);
  if (!ts || !Number.isFinite(Number(ts)) || signatures.length === 0) return false;
  if (toleranceSeconds > 0 && Math.abs(Math.floor(Date.now() / 1000) - Number(ts)) > toleranceSeconds) {
    return false;
  }

  const parts = [];
  if (dataId) parts.push(`id:${dataId}`);
  if (xRequestId) parts.push(`request-id:${xRequestId}`);
  parts.push(`ts:${ts}`);
  const manifest = `${parts.join(';')};`;
  const expected = crypto.createHmac('sha256', secret).update(manifest).digest('hex');

  return signatures.some((signature) => {
    const a = Buffer.from(signature, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  });
}

async function getPremiumPlan(connection) {
  const [plans] = await connection.query(
    `SELECT id, precio_centavos, moneda
     FROM plans
     WHERE code = 'premium'
     LIMIT 1`
  );
  if (plans.length === 0) {
    throw providerError('El plan Premium no está configurado', 500, 'PLAN_MISSING');
  }
  return plans[0];
}

function getPremiumAmount() {
  const cents = Number.parseInt(process.env.PREMIUM_PRICE_CENTAVOS || '0', 10);
  if (!Number.isFinite(cents) || cents <= 0) {
    throw providerError('El precio Premium no está configurado', 503, 'PLAN_PRICE_NOT_CONFIGURED');
  }
  return cents / 100;
}

async function createCheckoutSession(userId, options = {}) {
  const config = getConfig({ requireWebhookSecret: false });
  if (!options.email) {
    throw providerError('El usuario no tiene un email para iniciar el pago', 400, 'EMAIL_REQUIRED');
  }

  const [plans] = await db.query(
    `SELECT precio_centavos, moneda FROM plans WHERE code = 'premium' LIMIT 1`
  );
  const dbPrice = Number(plans[0]?.precio_centavos || 0);
  const amount = dbPrice > 0 ? dbPrice / 100 : getPremiumAmount();
  const currency = (plans[0]?.moneda || process.env.PREMIUM_CURRENCY || 'ARS').trim().toUpperCase();
  const preapprovalBody = {
    reason: 'Ryoiki Premium',
    external_reference: String(userId),
    payer_email: options.email,
    back_url: `${config.appBaseUrl}/?billing=success`,
    auto_recurring: {
      frequency: 1,
      frequency_type: 'months',
      transaction_amount: amount,
      currency_id: currency
    },
    status: 'pending'
  };

  const webhookUrl = getWebhookUrl(options.baseUrl);
  if (webhookUrl) preapprovalBody.notification_url = webhookUrl;

  const preapproval = await mpRequest(config, '/preapproval', {
    method: 'POST',
    body: preapprovalBody
  });

  const rawCheckoutUrl = isSandbox(config)
    ? (preapproval.sandbox_init_point || preapproval.init_point)
    : (preapproval.init_point || preapproval.sandbox_init_point);

  if (!rawCheckoutUrl) {
    throw providerError('Mercado Pago no devolvió una URL de pago', 502, 'BILLING_PROVIDER_ERROR');
  }

  return { url: normalizeMercadoPagoCheckoutUrl(rawCheckoutUrl), id: preapproval.id };
}

async function createPortalSession(userId) {
  const config = getConfig({ requireWebhookSecret: false });
  const [rows] = await db.query(
    `SELECT id, provider_subscription_id
     FROM subscriptions
     WHERE user_id = ? AND provider = 'mercadopago' AND status IN ('active', 'trialing')
     ORDER BY id DESC
     LIMIT 1`,
    [userId]
  );

  if (rows.length === 0 || !rows[0].provider_subscription_id) {
    throw providerError('No hay una suscripción de Mercado Pago activa para cancelar', 400, 'NO_BILLING_CUSTOMER');
  }

  await mpRequest(config, `/preapproval/${encodeURIComponent(rows[0].provider_subscription_id)}`, {
    method: 'PUT',
    body: { status: 'cancelled' }
  });

  await db.query(
    `UPDATE subscriptions
     SET status = 'canceled', updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND user_id = ?`,
    [rows[0].id, userId]
  );

  return {
    cancelled: true,
    message: 'Suscripción cancelada. Premium quedó desactivado.'
  };
}

function getPeriodEnd(preapproval) {
  const rawEnd = preapproval?.auto_recurring?.end_date || preapproval?.end_date;
  if (!rawEnd) return null;
  const parsed = new Date(rawEnd);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

async function userExists(connection, userId) {
  const [rows] = await connection.query(
    'SELECT id FROM usuarios WHERE id = ? LIMIT 1',
    [userId]
  );
  return rows.length > 0;
}

async function resolveSubscriptionUser(connection, existingUserId, externalReference) {
  if (existingUserId) return existingUserId;

  const referenceUser = Number(externalReference);
  if (!Number.isInteger(referenceUser) || referenceUser <= 0) return null;

  // Validar que el external_reference apunte a un usuario existente antes de
  // insertar; de lo contrario la FK (ER_NO_REFERENCED_ROW) haría fallar el webhook.
  if (!(await userExists(connection, referenceUser))) {
    return null;
  }
  return referenceUser;
}

async function upsertSubscription(connection, preapproval) {
  if (!preapproval?.id) return null;

  const providerSubscriptionId = String(preapproval.id);

  const [existing] = await connection.query(
    `SELECT id, user_id, status
     FROM subscriptions
     WHERE provider = 'mercadopago' AND provider_subscription_id = ?
     LIMIT 1`,
    [providerSubscriptionId]
  );

  const previousStatus = existing[0]?.status || null;
  const userId = await resolveSubscriptionUser(
    connection,
    existing[0]?.user_id,
    preapproval.external_reference
  );

  if (!userId) {
    logger.warn(`⚠️ Webhook de Mercado Pago sin usuario asociado para suscripción ${preapproval.id}`);
    return null;
  }

  const plan = await getPremiumPlan(connection);
  const status = mapMercadoPagoStatus(preapproval.status);
  const customerId = preapproval.payer_id ? String(preapproval.payer_id) : null;
  const periodEnd = getPeriodEnd(preapproval);

  // Upsert atómico respaldado por UNIQUE (provider, provider_subscription_id):
  // dos webhooks concurrentes del mismo recurso no pueden duplicar la fila.
  // En el UPDATE no se reasigna user_id (evita apropiarse de otra suscripción).
  await connection.query(
    `INSERT INTO subscriptions
       (user_id, plan_id, status, provider, provider_subscription_id, provider_customer_id, current_period_end)
     VALUES (?, ?, ?, 'mercadopago', ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       plan_id = VALUES(plan_id),
       status = VALUES(status),
       provider_customer_id = VALUES(provider_customer_id),
       current_period_end = VALUES(current_period_end),
       updated_at = CURRENT_TIMESTAMP`,
    [userId, plan.id, status, providerSubscriptionId, customerId, periodEnd]
  );

  return {
    userId,
    provider: 'mercadopago',
    providerSubscriptionId,
    planId: plan.id,
    previousStatus,
    status,
    currentPeriodEnd: periodEnd
  };
}

function extractPreapprovalId(resource) {
  if (!resource) return null;
  return (
    resource.preapproval_id
    || resource.metadata?.preapproval_id
    || resource.preapproval?.id
    || resource.auto_recurring?.preapproval_id
    || null
  );
}

function extractExternalReference(resource) {
  if (!resource) return null;
  return resource.external_reference || resource.metadata?.external_reference || null;
}

// Busca la suscripción por external_reference (guardamos el id de usuario ahí)
// cuando el pago no expone el preapproval_id. Devuelve el preapproval completo.
async function findPreapprovalByExternalReference(config, externalReference) {
  if (!externalReference) return null;
  const search = await mpRequest(
    config,
    `/preapproval/search?external_reference=${encodeURIComponent(String(externalReference))}`
  );
  const results = Array.isArray(search?.results) ? search.results : [];
  if (results.length === 0) return null;
  const match = results.find((item) => item?.status === 'authorized') || results[0];
  if (!match?.id) return null;
  return mpRequest(config, `/preapproval/${encodeURIComponent(match.id)}`);
}

// Un evento `payment`/`merchant_order` corresponde al cobro de la suscripción:
// se resuelve su preapproval (por campo directo o por external_reference) para
// no perder la activación de Premium cuando Mercado Pago solo envía el pago.
async function resolvePreapprovalForPayment(config, eventType, dataId) {
  const resource = eventType === 'merchant_order'
    ? await mpRequest(config, `/merchant_orders/${encodeURIComponent(dataId)}`)
    : await mpRequest(config, `/v1/payments/${encodeURIComponent(dataId)}`);

  const preapprovalId = extractPreapprovalId(resource);
  if (preapprovalId) {
    return mpRequest(config, `/preapproval/${encodeURIComponent(preapprovalId)}`);
  }

  return findPreapprovalByExternalReference(config, extractExternalReference(resource));
}

// Marca la transición como renovación cuando ya había una suscripción activa
// (es decir, el cobro corresponde a un ciclo recurrente, no al alta).
function markRenewalIfRecurring(transition) {
  if (!transition) return transition;
  if (transition.previousStatus === 'active' || transition.previousStatus === 'trialing') {
    transition.reason = 'renewal';
  }
  return transition;
}

async function processWebhookEvent(connection, eventType, dataId, config) {
  if (eventType === 'subscription_preapproval' || eventType === 'preapproval') {
    const preapproval = await mpRequest(config, `/preapproval/${encodeURIComponent(dataId)}`);
    const transition = await upsertSubscription(connection, preapproval);
    return transition ? [transition] : [];
  }

  if (eventType === 'subscription_authorized_payment' || eventType === 'authorized_payment') {
    const payment = await mpRequest(config, `/authorized_payments/${encodeURIComponent(dataId)}`);
    const preapprovalId = payment.preapproval_id
      || payment.preapproval?.id
      || payment.auto_recurring?.preapproval_id;
    if (preapprovalId) {
      const preapproval = await mpRequest(config, `/preapproval/${encodeURIComponent(preapprovalId)}`);
      const transition = markRenewalIfRecurring(await upsertSubscription(connection, preapproval));
      return transition ? [transition] : [];
    }
    return [];
  }

  if (eventType === 'payment' || eventType === 'merchant_order') {
    const preapproval = await resolvePreapprovalForPayment(config, eventType, dataId);
    if (preapproval) {
      const transition = markRenewalIfRecurring(await upsertSubscription(connection, preapproval));
      return transition ? [transition] : [];
    }
    // Pago sin suscripción asociada (pago único): queda registrado en
    // billing_events para auditoría pero no cambia entitlements.
    logger.info(`ℹ️ Webhook de Mercado Pago "${eventType}" registrado (pago único sin suscripción)`);
    return [];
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
  const query = req.query || {};
  const body = req.body || {};
  // El id que firma Mercado Pago es el del recurso (data.id), no el id de la
  // notificación (query.id). Usarlo de forma consistente evita fallos de firma.
  const dataId = query['data.id'] || body.data?.id;
  const xSignature = req.headers?.['x-signature'];
  const xRequestId = req.headers?.['x-request-id'];

  if (!verifyMercadoPagoSignature({
    xSignature,
    xRequestId,
    dataId,
    secret: config.webhookSecret
  })) {
    throw providerError('Firma de webhook inválida', 400, 'INVALID_SIGNATURE');
  }

  if (!dataId) {
    throw providerError('Webhook sin recurso asociado', 400, 'INVALID_WEBHOOK_BODY');
  }

  const eventType = query.type || query.topic || body.type || body.topic || '';
  const action = body.action || query.action || '';
  const rawEventId = body.id || query.id || body.date_created || '';
  const eventId = `${eventType}:${dataId}:${action}:${rawEventId}`;

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [existingEvents] = await connection.query(
      `SELECT id FROM billing_events WHERE provider = 'mercadopago' AND event_id = ? LIMIT 1`,
      [eventId]
    );
    if (existingEvents.length > 0) {
      await connection.rollback();
      return { received: true, duplicate: true };
    }

    await connection.query(
      `INSERT INTO billing_events (provider, event_id, type, payload)
       VALUES ('mercadopago', ?, ?, ?)`,
      [eventId, eventType || 'unknown', serializeBillingPayload(body)]
    );

    const transitions = await processWebhookEvent(connection, eventType, dataId, config);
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

// Reconciliación bajo demanda: si el webhook se perdió o el evento quedó
// deduplicado, consulta la suscripción del usuario en Mercado Pago y
// guarda/actualiza la fila correspondiente.
async function syncSubscription(userId) {
  const config = getConfig({ requireWebhookSecret: false });
  const reference = Number(userId);
  if (!Number.isInteger(reference) || reference <= 0) {
    return { synced: false, status: null };
  }

  const preapproval = await findPreapprovalByExternalReference(config, reference);
  if (!preapproval) return { synced: false, status: null };

  const status = mapMercadoPagoStatus(preapproval.status);
  if (status !== 'active') return { synced: false, status };

  const transition = await upsertSubscription(db, preapproval);
  dispatchTransitions(transition ? [transition] : []);
  return { synced: true, status };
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
  handleWebhook,
  syncSubscription,
  upsertSubscription,
  verifyMercadoPagoSignature,
  mapMercadoPagoStatus,
  normalizeMercadoPagoCheckoutUrl,
  isBillingConfigured
};
