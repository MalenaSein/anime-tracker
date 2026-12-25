const stripeProvider = require('./stripeProvider');
const mercadoPagoProvider = require('./mercadoPagoProvider');

function getProviderName() {
  return (process.env.BILLING_PROVIDER || 'mercadopago').trim().toLowerCase();
}

function getProviderModule(provider = getProviderName()) {
  if (provider === 'stripe') return stripeProvider;
  if (provider === 'mercadopago' || provider === 'mercado_pago') return mercadoPagoProvider;
  return null;
}

function providerUnsupportedError() {
  const error = new Error('El proveedor de pagos configurado no está soportado');
  error.statusCode = 503;
  error.code = 'BILLING_PROVIDER_UNSUPPORTED';
  return error;
}

function requireProvider() {
  const provider = getProviderName();
  const module = getProviderModule(provider);
  if (!module) throw providerUnsupportedError();
  return { provider, module };
}

async function createCheckoutSession(userId, options) {
  const { module } = requireProvider();
  return module.createCheckoutSession(userId, options);
}

async function createPortalSession(userId) {
  const { module } = requireProvider();
  return module.createPortalSession(userId);
}

async function handleWebhook(req) {
  const { module } = requireProvider();
  return module.handleWebhook(req);
}

function isBillingConfigured() {
  try {
    const { module } = requireProvider();
    return module.isBillingConfigured();
  } catch {
    return false;
  }
}

module.exports = {
  createCheckoutSession,
  createPortalSession,
  handleWebhook,
  isBillingConfigured,
  getProviderName,
  getProviderModule,
  verifyStripeSignature: stripeProvider.verifyStripeSignature,
  mapStripeStatus: stripeProvider.mapStripeStatus,
  verifyMercadoPagoSignature: mercadoPagoProvider.verifyMercadoPagoSignature,
  mapMercadoPagoStatus: mercadoPagoProvider.mapMercadoPagoStatus,
  normalizeMercadoPagoCheckoutUrl: mercadoPagoProvider.normalizeMercadoPagoCheckoutUrl
};
