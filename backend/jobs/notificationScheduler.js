const cron = require('node-cron');
const db = require('../config/database');
const { notifyUser } = require('../services/notificationService');
const { buildNotificationLinks } = require('../utils/notificationLinks');
const logger = require('../utils/logger');

const days = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const SCHEDULER_TIMEZONE = process.env.SCHEDULER_TIMEZONE || 'America/Argentina/Buenos_Aires';

// Ventana de recuperación: si el proceso dormía o se reinició justo en el
// minuto exacto, enviamos el recordatorio hasta N minutos tarde. La tabla
// schedule_notifications sigue garantizando que se envíe una sola vez.
const NOTIFICATION_WINDOW_MINUTES = Number(process.env.SCHEDULE_WINDOW_MINUTES) || 5;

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

// Hora "de pared" en la zona configurada, sin depender de la TZ del servidor.
function getLocalTime(now = new Date()) {
  return new Date(now.toLocaleString('en-US', { timeZone: SCHEDULER_TIMEZONE }));
}

// ¿El horario cae dentro de la ventana [ahora - N min, ahora] del día actual?
function isWithinWindow(schedule, localTime, windowMinutes) {
  if (Number(schedule.day) !== (localTime.getDay() + 6) % 7) return false;
  const scheduledMinutes = Number(schedule.hour) * 60 + Number(schedule.minute);
  const currentMinutes = localTime.getHours() * 60 + localTime.getMinutes();
  const diff = currentMinutes - scheduledMinutes;
  return diff >= 0 && diff <= windowMinutes;
}

function getOccurrence(schedule, localTime) {
  const occurrence = new Date(localTime);
  occurrence.setHours(Number(schedule.hour), Number(schedule.minute), 0, 0);
  return formatScheduledFor(occurrence);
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
  const now = new Date();
  const localTime = getLocalTime(now);
  const currentDay = (localTime.getDay() + 6) % 7; // Lunes=0, Domingo=6

  logger.debug(
    `Son las ${localTime.getHours()}:${localTime.getMinutes().toString().padStart(2, '0')} ` +
    `(${SCHEDULER_TIMEZONE}) - verificando horarios...`
  );

  const [candidateSchedules] = await db.query(
    `SELECT s.*, a.nombre as anime_nombre, a.imagen_url as anime_imagen,
            ast.url as streaming_url, ss.nombre as streaming_service
     FROM schedules s
     JOIN animes a ON s.anime_id = a.id
     LEFT JOIN anime_streaming ast ON ast.anime_id = a.id
     LEFT JOIN streaming_services ss ON ss.id = ast.service_id
     LEFT JOIN notification_settings ns ON ns.user_id = s.user_id
     WHERE s.day = ?
     AND s.notification_enabled = true
     AND (ns.calendar_enabled IS NULL OR ns.calendar_enabled = TRUE)`,
    [currentDay]
  );

  const schedulesToNotify = candidateSchedules.filter(
    (schedule) => isWithinWindow(schedule, localTime, NOTIFICATION_WINDOW_MINUTES)
  );

  if (schedulesToNotify.length === 0) return;

  logger.info(`📧 ¡Encontrados ${schedulesToNotify.length} episodio(s) para notificar!`);

  const notifiedThisRun = new Set();

  for (const schedule of schedulesToNotify) {
    const occurrence = getOccurrence(schedule, localTime);
    const dedupeKey = `${schedule.id}-${occurrence}`;
    if (notifiedKeys.has(dedupeKey) || notifiedThisRun.has(dedupeKey)) continue;

    let claimed;
    try {
      claimed = await claimNotification(schedule.id, occurrence);
    } catch (error) {
      logger.error(`❌ Error reservando notificación para ${schedule.anime_nombre}:`, error.message);
      continue;
    }
    if (!claimed) continue;
    notifiedThisRun.add(dedupeKey);

    const episodeTime = `${schedule.hour.toString().padStart(2, '0')}:${schedule.minute.toString().padStart(2, '0')}`;
    const links = buildNotificationLinks(schedule.anime_id, schedule.streaming_url);
    const body = `${schedule.anime_nombre} - ${episodeTime}`;

    // Un único camino (in-app + push) con ícono de la portada y enlace in-app
    // al calendario; el push usa el servicio de streaming si está disponible.
    try {
      await notifyUser({
        userId: schedule.user_id,
        type: 'calendar',
        titleKey: 'notifications.newEpisode.title',
        params: { anime: schedule.anime_nombre },
        body,
        link: '?view=calendar',
        pushUrl: links.targetUrl,
        icon: schedule.anime_imagen || null,
        animeId: schedule.anime_id,
        tag: `calendar-${schedule.anime_id}`,
        data: {
          service: schedule.streaming_service || null
        }
      });
      notifiedKeys.add(dedupeKey);
      logger.info(`✅ Notificación enviada para: ${schedule.anime_nombre}`);
    } catch (error) {
      logger.warn(`⚠️ No se pudo registrar/enviar la notificación para ${schedule.anime_nombre}:`, error.message);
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
  getLocalTime,
  isWithinWindow,
  getOccurrence,
  NOTIFICATION_WINDOW_MINUTES,
  isSchedulerRunning
};
