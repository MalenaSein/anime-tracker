// ============================================
// PLANTILLAS DE EMAIL (HTML inline)
// ============================================
// Devuelve { subject, html } por tipo de correo, en el idioma del destinatario
// (usando el i18n del backend). El HTML es autocontenido y con estilos inline
// para maximizar la compatibilidad con los clientes de correo.

const { t, normalizeLanguage } = require('../i18n');
const { getAppBaseUrl } = require('../utils/notificationLinks');

const ACCENT = '#8e3a4b';
const TEXT = '#1f2430';
const MUTED = '#6b7280';
const BORDER = '#e5e7eb';

function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDate(value, lang) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const locale = normalizeLanguage(lang) === 'en' ? 'en-US' : 'es-AR';
  try {
    return new Intl.DateTimeFormat(locale, {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      // La DB se lee en UTC (mysql2 timezone 'Z'); formateamos igual para no
      // desplazar el día según la TZ del proceso.
      timeZone: 'UTC'
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function layout({ lang, heading, paragraphs, ctaText, ctaUrl }) {
  const brand = escapeHtml(t(lang, 'emails.brand'));
  const footer = escapeHtml(t(lang, 'emails.footer'));
  const bodyHtml = paragraphs
    .filter(Boolean)
    .map((text) => `<p style="margin:0 0 16px;line-height:1.6;">${escapeHtml(text)}</p>`)
    .join('');

  const button = ctaText && ctaUrl
    ? `<a href="${escapeHtml(ctaUrl)}" style="display:inline-block;background:${ACCENT};color:#ffffff;`
      + `text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:600;margin-top:8px;">`
      + `${escapeHtml(ctaText)}</a>`
    : '';

  return `<!DOCTYPE html>
<html lang="${escapeHtml(normalizeLanguage(lang))}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(heading)}</title>
  </head>
  <body style="margin:0;padding:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:${TEXT};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:24px 0;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
                 style="max-width:520px;background:#ffffff;border:1px solid ${BORDER};border-radius:12px;overflow:hidden;">
            <tr>
              <td style="padding:20px 28px;border-bottom:1px solid ${BORDER};font-size:18px;font-weight:700;color:${ACCENT};">
                ${brand}
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <h1 style="margin:0 0 18px;font-size:20px;line-height:1.3;color:${TEXT};">${escapeHtml(heading)}</h1>
                ${bodyHtml}
                ${button}
              </td>
            </tr>
            <tr>
              <td style="padding:18px 28px;border-top:1px solid ${BORDER};font-size:12px;color:${MUTED};line-height:1.5;">
                ${footer}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function buildEmail({ type, lang, username, plan, expiresAt, ctaUrl }) {
  const language = normalizeLanguage(lang);
  const dateText = formatDate(expiresAt, language);
  const params = {
    username: username || '',
    plan: plan || t(language, 'emails.brand'),
    expiresAt: dateText || ''
  };
  const greeting = username ? t(language, 'emails.greeting', params) : null;

  const paragraphs = [greeting, t(language, `emails.${type}.intro`, params)];

  if (dateText && type !== 'paymentFailed') {
    paragraphs.push(`${t(language, 'emails.expiresLabel')}: ${dateText}`);
  }

  return {
    subject: t(language, `emails.${type}.subject`),
    html: layout({
      lang: language,
      heading: t(language, `emails.${type}.heading`, params),
      paragraphs,
      ctaText: t(language, `emails.${type}.cta`),
      ctaUrl: ctaUrl || getAppBaseUrl()
    })
  };
}

const activatedEmail = (options = {}) => buildEmail({ ...options, type: 'activated' });
const renewalEmail = (options = {}) => buildEmail({ ...options, type: 'renewal' });
const paymentFailedEmail = (options = {}) => buildEmail({ ...options, type: 'paymentFailed' });
const canceledEmail = (options = {}) => buildEmail({ ...options, type: 'canceled' });
const renewalReminderEmail = (options = {}) => buildEmail({ ...options, type: 'renewalReminder' });

module.exports = {
  activatedEmail,
  renewalEmail,
  paymentFailedEmail,
  canceledEmail,
  renewalReminderEmail,
  buildEmail,
  formatDate,
  escapeHtml
};
