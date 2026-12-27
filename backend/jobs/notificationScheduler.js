const cron = require('node-cron');
const db = require('../config/database');
const { sendEpisodeNotification } = require('../services/pushNotificationService');
const { createNotification } = require('../services/notificationService');
const { buildNotificationLinks } = require('../utils/notificationLinks');
const logger = require('../utils/logger');

const days = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const SCHEDULER_TIMEZONE = process.env.SCHEDULER_TIMEZONE || 'America/Argentina/Buenos_Aires';

// Los webhooks de pago pueden contener datos personales (email, nombre,
// dirección). Los purgamos pasado el período de retención configurable.
const BILLING_EVENTS_RETENTION_DAYS = Number(process.env.BILLING_EVENTS_RETENTION_DAYS) || 90;

// Caché en memoria solo como atajo; la fuente de verdad es la tabla
// schedule_notifications (idempotencia entre instancias/reinicios).
const notifiedKeys = new Set();

// Evita que dos ejecuciones del cron se solapen si una corrida tarda >60 s.
let isRunning = false;

// Estado observable para diagnóstico (se expone vía /health).
let schedulerStarted = false;

function formatScheduledFor(date) {
  const pad = (value, size = 2) => String(value).padStart(size, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:00`;
}

// Reclama la ocurrencia de forma atómica. Devuelve false si ya fue notificada
// (por esta instancia, otra instancia o un reinicio previo).
async function claimNotification(scheduleId, scheduledFor) {
  try {
    await db.query(
      `INSERT INTO schedule_notifications (schedule_id, scheduled_for)
       VALUES (?, ?)`,
      [scheduleId, scheduledFor]
    );
    return true;
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return false;
    throw error;
  }
}

// ============================================
// SCHEDULER DE NOTIFICACIONES
// ============================================
// Se ejecuta CADA MINUTO para verificar si hay episodios en este momento

const runScheduledNotifications = async () => {
  // Obtener hora actual en la zona configurada
  const now = new Date();
  const localTime = new Date(now.toLocaleString('en-US', { timeZone: SCHEDULER_TIMEZONE }));

  // Convertir día de la semana (Domingo=0 -> Domingo=6)
  const currentDay = (localTime.getDay() + 6) % 7; // Lunes=0, Domingo=6
  const currentHour = localTime.getHours();
  const currentMinute = localTime.getMinutes();
  const scheduledFor = formatScheduledFor(localTime);

  logger.debug(`Son las ${currentHour}:${currentMinute.toString().padStart(2, '0')} (${SCHEDULER_TIMEZONE}) - verificando horarios...`);

  const [schedulesToNotify] = await db.query(
    `SELECT s.*, a.nombre as anime_nombre, u.email as user_email,
            ast.url as streaming_url, ss.nombre as streaming_service
     FROM schedules s
     JOIN animes a ON s.anime_id = a.id
     JOIN usuarios u ON s.user_id = u.id
     LEFT JOIN anime_streaming ast ON ast.anime_id = a.id
     LEFT JOIN streaming_services ss ON ss.id = ast.service_id
     LEFT JOIN notification_settings ns ON ns.user_id = s.user_id
     WHERE s.day = ?
     AND s.hour = ?
     AND s.minute = ?
     AND s.notification_enabled = true
     AND (ns.calendar_enabled IS NULL OR ns.calendar_enabled = TRUE)
     AND a.estado = 'viendo'`,
    [currentDay, currentHour, currentMinute]
  );

  if (schedulesToNotify.length === 0) return;

  logger.info(`📧 ¡Encontrados ${schedulesToNotify.length} episodio(s) para notificar!`);

  for (const schedule of schedulesToNotify) {
    const dedupeKey = `${schedule.id}-${scheduledFor}`;
    if (notifiedKeys.has(dedupeKey)) continue;

    let claimed;
    try {
      claimed = await claimNotification(schedule.id, scheduledFor);
    } catch (error) {
      logger.error(`❌ Error reservando notificación para ${schedule.anime_nombre}:`, error.message);
      continue;
    }
    if (!claimed) continue;

    const episodeTime = `${days[schedule.day]} ${schedule.hour.toString().padStart(2, '0')}:${schedule.minute.toString().padStart(2, '0')}`;
    const links = buildNotificationLinks(schedule.anime_id, schedule.streaming_url);
    const body = `${schedule.anime_nombre} - ${episodeTime}`;

    // Registro in-app: deja constancia del episodio en la campanita aunque el
    // push falle (además sirve para verificar que el scheduler se ejecutó).
    try {
      await createNotification({
        userId: schedule.user_id,
        type: 'calendar',
        title: `🎬 Nuevo episodio: ${schedule.anime_nombre}`,
        body,
        link: links.fallbackUrl
      });
    } catch (error) {
      logger.warn(`⚠️ No se pudo registrar la notificación in-app para ${schedule.anime_nombre}:`, error.message);
    }

    try {
      const sent = await sendEpisodeNotification(
        schedule.user_email,
        schedule.anime_nombre,
        episodeTime,
        {
          animeId: schedule.anime_id,
          service: schedule.streaming_service,
          ...links
        }
      );
      if (sent) {
        notifiedKeys.add(dedupeKey);
        logger.info(`✅ Notificación enviada para: ${schedule.anime_nombre}`);
      } else {
        logger.warn(`⚠️ No se pudo enviar la notificación para: ${schedule.anime_nombre}`);
      }
    } catch (error) {
      logger.error(`❌ Error enviando notificación para ${schedule.anime_nombre}:`, error.message);
    }
  }
};

// ============================================
// RETENCIÓN DE EVENTOS DE FACTURACIÓN
// ============================================
// Se ejecuta una vez al día y elimina los webhooks antiguos para no
// conservar datos personales indefinidamente.
async function pruneBillingEvents() {
  try {
    const [result] = await db.query(
      `DELETE FROM billing_events
       WHERE processed_at < (NOW() - INTERVAL ? DAY)`,
      [BILLING_EVENTS_RETENTION_DAYS]
    );
    const deleted = result?.affectedRows ?? 0;
    if (deleted > 0) {
      logger.info(`🧹 Eliminados ${deleted} evento(s) de facturación antiguos (>${BILLING_EVENTS_RETENTION_DAYS} días)`);
    }
  } catch (error) {
    logger.error('❌ Error purgando eventos de facturación:', error.message);
  }
}

const scheduleNotifications = () => {
  cron.schedule('* * * * *', async () => {
    if (isRunning) {
      logger.warn('⚠️ El scheduler anterior aún no terminó; se omite esta ejecución.');
      return;
    }
    isRunning = true;
    try {
      await runScheduledNotifications();

      // Limpiar claves viejas para no crecer indefinidamente
      if (notifiedKeys.size > 1000) {
        notifiedKeys.clear();
      }
    } catch (error) {
      logger.error('❌ Error en el scheduler de notificaciones:', error);
    } finally {
      isRunning = false;
    }
  });

  // Purga diaria a las 3:00 en la zona configurada.
  cron.schedule('0 3 * * *', pruneBillingEvents, { timezone: SCHEDULER_TIMEZONE });

  schedulerStarted = true;
  logger.info('📧 Scheduler de notificaciones iniciado (se ejecuta cada minuto)');
};

function isSchedulerRunning() {
  return schedulerStarted;
}

module.exports = {
  scheduleNotifications,
  runScheduledNotifications,
  pruneBillingEvents,
  formatScheduledFor,
  isSchedulerRunning
};
