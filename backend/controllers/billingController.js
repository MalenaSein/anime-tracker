const db = require('../config/database');
const { sendDbErrorOr500 } = require('../utils/dbErrors');
const { getEntitlements, isBillingEnabled } = require('../services/entitlements');
const billingProvider = require('../services/billingProvider');
const logger = require('../utils/logger');

exports.getMe = async (req, res) => {
  try {
    res.json(await getEntitlements(req.user.id));
  } catch (error) {
    logger.error('❌ Error obteniendo entitlements:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.getPlans = async (req, res) => {
  try {
    const [plans] = await db.query(
      `SELECT code, nombre, descripcion, precio_centavos, moneda, periodo
       FROM plans
       WHERE activo = TRUE
       ORDER BY FIELD(code, 'free', 'premium')`
    );
    res.json({
      billingEnabled: isBillingEnabled(),
      billingConfigured: billingProvider.isBillingConfigured(),
      billingProvider: billingProvider.getProviderName(),
      billingProviders: billingProvider.getAvailableProviders(),
      plans
    });
  } catch (error) {
    logger.error('❌ Error obteniendo planes:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.createCheckout = async (req, res) => {
  try {
    const plan = req.body?.plan || 'premium';
    const provider = req.body?.provider;
    if (plan !== 'premium') {
      return res.status(400).json({ error: 'Plan inválido', code: 'INVALID_PLAN' });
    }
    const entitlements = await getEntitlements(req.user.id);
    if (entitlements.premium) {
      return res.status(409).json({ error: 'Ya tenés Premium activo', code: 'ALREADY_PREMIUM' });
    }
    const host = typeof req.get === 'function' ? req.get('host') : req.headers?.host;
    const baseUrl = host ? `${req.protocol || 'http'}://${host}` : undefined;
    const session = await billingProvider.createCheckoutSession(req.user.id, {
      plan,
      provider,
      email: req.user.email,
      baseUrl
    });
    res.json(session);
  } catch (error) {
    logger.error('❌ Error creando checkout:', error);
    const status = error.statusCode || 503;
    res.status(status).json({ error: error.message, code: error.code || 'BILLING_ERROR' });
  }
};

exports.createPortal = async (req, res) => {
  try {
    const entitlements = await getEntitlements(req.user.id);
    const provider = req.body?.provider || entitlements.provider || undefined;
    const session = await billingProvider.createPortalSession(req.user.id, { provider });
    res.json(session);
  } catch (error) {
    logger.error('❌ Error creando sesión del portal:', error);
    const status = error.statusCode || 503;
    res.status(status).json({ error: error.message, code: error.code || 'BILLING_ERROR' });
  }
};

exports.sync = async (req, res) => {
  try {
    const provider = req.body?.provider || undefined;
    const result = await billingProvider.syncSubscription(req.user.id, { provider });
    res.json({ ...result, entitlements: await getEntitlements(req.user.id) });
  } catch (error) {
    logger.error('❌ Error sincronizando suscripción:', error);
    const status = error.statusCode || 503;
    res.status(status).json({ error: error.message, code: error.code || 'BILLING_ERROR' });
  }
};

exports.webhook = async (req, res) => {
  try {
    await billingProvider.handleWebhook(req, req.params.provider);
    res.json({ received: true });
  } catch (error) {
    logger.error('❌ Error procesando webhook de pago:', error);
    const status = error.statusCode || 503;
    res.status(status).json({ error: error.message, code: error.code || 'BILLING_ERROR' });
  }
};
