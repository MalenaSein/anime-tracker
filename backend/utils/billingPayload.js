// Los webhooks de pago traen datos personales (emails, nombres, direcciones).
// Guardamos solo un extracto acotado para auditoría y deduplicación, no el
// cuerpo completo, y una tarea diaria purga los eventos antiguos.
const MAX_PAYLOAD_LENGTH = 20000;

function serializeBillingPayload(body) {
  let json;
  try {
    json = JSON.stringify(body ?? {});
  } catch {
    return JSON.stringify({ truncated: true, reason: 'unserializable' });
  }

  if (json.length > MAX_PAYLOAD_LENGTH) {
    return JSON.stringify({ truncated: true, originalLength: json.length });
  }

  return json;
}

module.exports = { serializeBillingPayload, MAX_PAYLOAD_LENGTH };
