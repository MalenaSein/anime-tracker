function providerError(message, statusCode, code) {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  return error;
}

async function createCheckoutSession() {
  throw providerError('Los pagos todavía no están habilitados', 503, 'BILLING_DISABLED');
}

async function createPortalSession() {
  throw providerError('Los pagos todavía no están habilitados', 503, 'BILLING_DISABLED');
}

async function handleWebhook() {
  throw providerError('Webhook de pagos no configurado', 503, 'BILLING_DISABLED');
}

module.exports = {
  createCheckoutSession,
  createPortalSession,
  handleWebhook
};
