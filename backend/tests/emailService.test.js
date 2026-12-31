const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const backendDir = path.resolve(__dirname, '..');
const resendPath = require.resolve('resend', { paths: [backendDir] });

const sent = [];
let sendResult = { data: { id: 'em_1' }, error: null };

class FakeResend {
  constructor(apiKey) {
    this.apiKey = apiKey;
    this.emails = {
      send: async (payload, options) => {
        sent.push({ payload, options, apiKey });
        return sendResult;
      }
    };
  }
}

require.cache[resendPath] = {
  id: resendPath,
  filename: resendPath,
  loaded: true,
  exports: { Resend: FakeResend }
};

const emailService = require('../services/emailService');

function withEnv(values) {
  const previous = {};
  for (const [key, value] of Object.entries(values)) {
    previous[key] = process.env[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  return () => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
}

const EMAIL_ENV = {
  RESEND_API_KEY: 're_test_123',
  EMAIL_FROM: 'Ryoiki <premium@ryoiki.com.ar>',
  EMAIL_REPLY_TO: undefined
};

test('sin configuración el email se omite y no se envía', async () => {
  const restoreEnv = withEnv({ RESEND_API_KEY: undefined, EMAIL_FROM: undefined });
  emailService.resetClient();
  sent.length = 0;
  try {
    assert.equal(emailService.isEmailConfigured(), false);
    const result = await emailService.sendEmail({
      to: 'ana@example.com', subject: 'Hola', html: '<p>hi</p>'
    });
    assert.deepEqual(result, { skipped: true });
    assert.equal(sent.length, 0);
  } finally {
    restoreEnv();
  }
});

test('con configuración envía usando from/to y devuelve el id', async () => {
  const restoreEnv = withEnv(EMAIL_ENV);
  emailService.resetClient();
  sent.length = 0;
  sendResult = { data: { id: 'em_1' }, error: null };
  try {
    assert.equal(emailService.isEmailConfigured(), true);
    const result = await emailService.sendEmail({
      to: 'ana@example.com',
      subject: '¡Ya sos Premium!',
      html: '<p>hola</p>',
      idempotencyKey: 'activated:stripe:sub_1'
    });
    assert.deepEqual(result, { id: 'em_1' });
    assert.equal(sent.length, 1);
    assert.equal(sent[0].payload.from, 'Ryoiki <premium@ryoiki.com.ar>');
    assert.deepEqual(sent[0].payload.to, ['ana@example.com']);
    assert.equal(sent[0].options.idempotencyKey, 'activated:stripe:sub_1');
  } finally {
    restoreEnv();
  }
});

test('si el SDK devuelve error, no lanza y lo reporta', async () => {
  const restoreEnv = withEnv(EMAIL_ENV);
  emailService.resetClient();
  sent.length = 0;
  sendResult = { data: null, error: { message: 'dominio no verificado' } };
  try {
    const result = await emailService.sendEmail({
      to: 'ana@example.com', subject: 'X', html: '<p>x</p>'
    });
    assert.equal(result.error, 'dominio no verificado');
  } finally {
    sendResult = { data: { id: 'em_1' }, error: null };
    restoreEnv();
  }
});

test('sin destinatario/asunto/cuerpo se omite', async () => {
  const restoreEnv = withEnv(EMAIL_ENV);
  emailService.resetClient();
  sent.length = 0;
  try {
    const result = await emailService.sendEmail({ to: 'ana@example.com' });
    assert.equal(result.skipped, true);
    assert.equal(sent.length, 0);
  } finally {
    restoreEnv();
  }
});
