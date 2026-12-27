const stripeProvider = require('./stripeProvider');
const mercadoPagoProvider = require('./mercadoPagoProvider');

const PROVIDERS = {
  mercadopago: mercadoPagoProvider,
  stripe: stripeProvider
};

const ALIASES = {
  mercado_pago: 'mercadopago',
  'mercado pago': 'mercadopago'
};

// Normaliza el nombre del proveedor; null si viene vacío.
function normalizeProviderName(name) {
  if (name === undefined || name === null || name === '') return null;
  const key = String(name).trim().toLowerCase();
  return ALIASES[key] || key;
}

// Proveedor por defecto cuando el cliente no especifica uno.
function getProviderName() {
  return normalizeProviderName(process.env.BILLING_PROVIDER) || 'mercadopago';
}

function getProviderModule(name) {
  return PROVIDERS[normalizeProviderName(name)] || null;
}

function providerUnsupportedError() {
  const error = new Error('El proveedor de pagos configurado no está soportado');
  error.statusCode = 503;
  error.code = 'BILLING_PROVIDER_UNSUPPORTED';
  return error;
}

function providerMismatchError() {
  const error = new Error('Ese proveedor de pago no está disponible');
  error.statusCode = 503;
  error.code = 'BILLING_PROVIDER_UNAVAILABLE';
  return error;
}

// Proveedores configurados y listos para usar (puede haber más de uno a la vez).
function getAvailableProviders() {
  const defaultName = getProviderName();
  return Object.entries(PROVIDERS)
    .filter(([, module]) => module.isBillingConfigured())
    .map(([name]) => ({ name, default: name === defaultName }));
}

// Resuelve el módulo a usar: el pedido explícito o, si no, el por defecto.
// Si el pedido no está configurado, se rechaza (evita cobrar por un proveedor vacío).
function resolveProvider(requestedName) {
  const name = normalizeProviderName(requestedName) || getProviderName();
  const module = getProviderModule(name);
  if (!module) throw providerUnsupportedError();
  if (requestedName && !module.isBillingConfigured()) throw providerMismatchError();
  return { provider: name, module };
}

async function createCheckoutSession(userId, options = {}) {
  const { module } = resolveProvider(options.provider);
  return module.createCheckoutSession(userId, options);
}

async function createPortalSession(userId, options = {}) {
  const { module } = resolveProvider(options.provider);
  return module.createPortalSession(userId);
}

async function syncSubscription(userId, options = {}) {
  const requested = normalizeProviderName(options.provider);

  // Con proveedor explícito se respeta tal cual.
  if (requested) {
    const { module } = resolveProvider(requested);
    if (typeof module.syncSubscription !== 'function') {
      return { synced: false, status: null };
    }
    return module.syncSubscription(userId);
  }

  // Sin proveedor explícito, reconcilia contra todos los proveedores
  // configurados: así el reconcile del cliente cubre tanto Mercado Pago como
  // Stripe sin que el frontend tenga que conocer el proveedor activo.
  const available = getAvailableProviders();
  if (available.length === 0) {
    return { synced: false, status: null };
  }

  let synced = false;
  let status = null;
  for (const { name } of available) {
    const module = getProviderModule(name);
    if (typeof module?.syncSubscription !== 'function') continue;
    const result = await module.syncSubscription(userId);
    if (result?.synced) synced = true;
    if (!status && result?.status) status = result.status;
  }
  return { synced, status };
}

async function handleWebhook(req, providerName) {
  const { module } = resolveProvider(providerName);
  return module.handleWebhook(req);
}

// Sin argumento: ¿hay al menos un proveedor listo? Con nombre: ese proveedor.
function isBillingConfigured(providerName) {
  if (providerName) {
    const module = getProviderModule(providerName);
    return Boolean(module && module.isBillingConfigured());
  }
  if (process.env.BILLING_ENABLED !== 'true') return false;
  return Object.values(PROVIDERS).some((module) => module.isBillingConfigured());
}

module.exports = {
  createCheckoutSession,
  createPortalSession,
  handleWebhook,
  syncSubscription,
  isBillingConfigured,
  getProviderName,
  getProviderModule,
  getAvailableProviders,
  resolveProvider,
  verifyStripeSignature: stripeProvider.verifyStripeSignature,
  mapStripeStatus: stripeProvider.mapStripeStatus,
  verifyMercadoPagoSignature: mercadoPagoProvider.verifyMercadoPagoSignature,
  mapMercadoPagoStatus: mercadoPagoProvider.mapMercadoPagoStatus,
  normalizeMercadoPagoCheckoutUrl: mercadoPagoProvider.normalizeMercadoPagoCheckoutUrl
};
