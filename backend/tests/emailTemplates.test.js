const test = require('node:test');
const assert = require('node:assert/strict');
const templates = require('../services/emailTemplates');

test('activatedEmail en español incluye asunto, saludo y plan', () => {
  const { subject, html } = templates.activatedEmail({
    lang: 'es',
    username: 'Ana',
    plan: 'Premium',
    expiresAt: '2027-01-15'
  });
  assert.match(subject, /Premium/);
  assert.match(html, /Hola Ana/);
  assert.match(html, /Premium/);
  assert.match(html, /Próximo cobro/);
  assert.equal(html.includes('undefined'), false);
});

test('activatedEmail en inglés usa el diccionario en', () => {
  const { subject, html } = templates.activatedEmail({
    lang: 'en',
    username: 'Ana',
    plan: 'Premium',
    expiresAt: '2027-01-15'
  });
  assert.match(subject, /Premium/);
  assert.match(html, /Hi Ana/);
  assert.match(html, /Next charge/);
});

test('el username se escapa para evitar HTML inyectado', () => {
  const { html } = templates.activatedEmail({
    lang: 'es',
    username: '<script>alert(1)</script>'
  });
  assert.equal(html.includes('<script>'), false);
  assert.match(html, /&lt;script&gt;/);
});

test('paymentFailedEmail no muestra la fecha de próximo cobro', () => {
  const { html } = templates.paymentFailedEmail({
    lang: 'es',
    username: 'Ana',
    plan: 'Premium',
    expiresAt: '2027-01-15'
  });
  assert.match(html, /medio de pago/i);
  assert.equal(html.includes('Próximo cobro'), false);
});

test('renewalReminderEmail incluye la fecha de renovación formateada', () => {
  const { html } = templates.renewalReminderEmail({
    lang: 'es',
    username: 'Ana',
    plan: 'Premium',
    expiresAt: '2027-01-15'
  });
  assert.match(html, /15 de enero de 2027/);
});

test('lang desconocido cae al español', () => {
  const { html } = templates.canceledEmail({ lang: 'fr', username: 'Ana', plan: 'Premium' });
  assert.match(html, /Suscripción cancelada/);
});
