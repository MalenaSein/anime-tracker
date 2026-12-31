// ============================================
// SCHEDULER DE CORREOS DE SUSCRIPCIÓN
// ============================================
// Envía el recordatorio de renovación de Premium a los pocos días del próximo
// cobro. Corre una vez al día. La idempotencia la garantiza `email_events`
// (dedupe_key por suscripción y período), así que repetir la pasada no duplica.

const cron = require('node-cron');
const db = require('../config/database');
const { sendRenewalReminder } = require('../services/billingEmails');
const { isEmailConfigured } = require('../services/emailService');
const logger = require('../utils/logger');

const SCHEDULER_TIMEZONE = process.env.SCHEDULER_TIMEZONE || 'America/Argentina/Buenos_Aires';
const RENEWAL_REMINDER_DAYS = Math.max(1, Number(process.env.RENEWAL_REMINDER_DAYS) || 3);

let isRunning = false;
let schedulerStarted = false;

async function runBillingReminders() {
  if (!isEmailConfigured()) return { skipped: true, reason: 'NOT_CONFIGURED' };
  if (isRunning) {
    logger.debug('⏭️ La pasada anterior de recordatorios aún no terminó; se omite.');
    return { skipped: true };
  }

  isRunning = true;
  try {
    const cutoff = new Date(Date.now() + RENEWAL_REMINDER_DAYS * 24 * 60 * 60 * 1000);

    const [rows] = await db.query(
      `SELECT s.user_id, s.provider, s.provider_subscription_id, s.plan_id, s.current_period_end
       FROM subscriptions s
       JOIN plans p ON p.id = s.plan_id
       WHERE s.status IN ('active', 'trialing')
         AND p.code = 'premium'
         AND s.current_period_end IS NOT NULL
         AND s.current_period_end > NOW()
         AND s.current_period_end <= ?`,
      [cutoff]
    );

    let sent = 0;
    for (const row of rows) {
      const result = await sendRenewalReminder(row.user_id, {
        provider: row.provider,
        providerSubscriptionId: row.provider_subscription_id,
        planId: row.plan_id,
        expiresAt: row.current_period_end
      });
      if (result?.sent) sent += 1;
    }

    if (sent > 0) {
      logger.info(`✉️ Recordatorios de renovación enviados: ${sent}`);
    }
    return { candidates: rows.length, sent };
  } catch (error) {
    logger.error('❌ Error enviando recordatorios de vencimiento:', error.message);
    throw error;
  } finally {
    isRunning = false;
  }
}

function scheduleBillingEmails() {
  if (schedulerStarted) return true;

  // Una vez al día a las 10:00 (zona configurada).
  cron.schedule('0 10 * * *', async () => {
    try {
      await runBillingReminders();
    } catch {
      // El error ya quedó logueado; la próxima pasada reintenta.
    }
  }, { timezone: SCHEDULER_TIMEZONE });

  schedulerStarted = true;
  logger.info(`✉️ Scheduler de correos de suscripción iniciado (diario 10:00, ${SCHEDULER_TIMEZONE})`);
  return true;
}

function isBillingEmailSchedulerRunning() {
  return schedulerStarted;
}

module.exports = {
  runBillingReminders,
  scheduleBillingEmails,
  isBillingEmailSchedulerRunning,
  RENEWAL_REMINDER_DAYS
};
