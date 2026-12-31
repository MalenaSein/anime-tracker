const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const logger = require('./utils/logger');

// ============================================
// VALIDACIÓN DE VARIABLES DE ENTORNO
// ============================================
const REQUIRED_ENV = ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME'];
const missingEnv = REQUIRED_ENV.filter((key) => !process.env[key]);

if (missingEnv.length > 0) {
  logger.error('💥 Faltan variables de entorno obligatorias:', missingEnv.join(', '));
  logger.error('   Revisá backend/.env.example. El servidor arrancará en modo degradado.');
}

const authRoutes = require('./routes/authRoutes');
const animeRoutes = require('./routes/animeRoutes');
const scheduleRoutes = require('./routes/scheduleRoutes');
const pushRoutes = require('./routes/pushRoutes');
const streamingRoutes = require('./routes/streamingRoutes');
const profileRoutes = require('./routes/profileRoutes');
const billingRoutes = require('./routes/billingRoutes');
const socialRoutes = require('./routes/socialRoutes');
const clubRoutes = require('./routes/clubRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const internalRoutes = require('./routes/internalRoutes');
const adsRoutes = require('./routes/adsRoutes');
const listRoutes = require('./routes/listRoutes');
const { isPushConfigured } = require('./services/pushNotificationService');
const { isEmailConfigured } = require('./services/emailService');
const { isSchedulerRunning } = require('./jobs/notificationScheduler');
const { UPLOAD_DIR, PUBLIC_UPLOAD_PATH, MEDIA_FOLDERS } = require('./config/storage');
const db = require('./config/database');
const { sendDbErrorOr500 } = require('./utils/dbErrors');

const app = express();

// Render está detrás de un proxy
app.set('trust proxy', 1);

// ============================================
// MIDDLEWARES
// ============================================
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' }
}));

const defaultOrigins = [
  'http://localhost:3000',
  'http://localhost:3001',
  'https://ryoiki.com.ar',
  'https://www.ryoiki.com.ar'
];
const allowedOrigins = (process.env.CORS_ORIGIN || defaultOrigins.join(','))
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error('Origen no permitido por CORS'));
  }
}));

app.use(express.json({
  limit: '4mb',
  verify: (req, res, buf) => {
    if (req.originalUrl.startsWith('/api/billing/webhook')) {
      req.rawBody = buf;
    }
  }
}));

// Imágenes subidas (avatares, banners e imágenes de clubes). Se guardan en la
// base de datos (tabla `media`) para sobrevivir a reinicios/deploys con
// filesystem efímero (p. ej. Render), y se sirven desde acá. Si no están en la
// base, cae al static de abajo (archivos viejos en disco, solo en local).
app.get(`${PUBLIC_UPLOAD_PATH}/:folder/:file`, async (req, res, next) => {
  const { folder, file } = req.params;
  if (!MEDIA_FOLDERS.includes(folder)) return next();

  try {
    const [rows] = await db.query(
      'SELECT mime, bytes FROM media WHERE path = ? LIMIT 1',
      [`${PUBLIC_UPLOAD_PATH}/${folder}/${file}`]
    );
    if (rows.length === 0) return next();

    res.setHeader('Content-Type', rows[0].mime || 'application/octet-stream');
    res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    return res.send(rows[0].bytes);
  } catch (error) {
    logger.error('❌ Error sirviendo imagen:', error.message);
    return sendDbErrorOr500(res, error, 'No se pudo cargar la imagen');
  }
});

// Fallback: archivos subidos antes de guardar en la base (solo filesystem local).
app.use(PUBLIC_UPLOAD_PATH, express.static(UPLOAD_DIR, {
  maxAge: '7d',
  setHeaders(res) {
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  }
}));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiadas peticiones. Intentá nuevamente en unos minutos.' }
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiados intentos. Intentá nuevamente en unos minutos.' }
});

// Endpoints que disparan llamadas a servicios externos (AniList/Jikan).
const importLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiadas importaciones. Esperá unos minutos.' }
});

const coversLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 80,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiadas actualizaciones de portadas. Esperá unos minutos.' }
});

// La búsqueda consulta AniList/Jikan (con caché); un tope generoso evita abuso.
const searchLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiadas búsquedas. Esperá unos minutos.' }
});

// Las novedades también consultan AniList/Jikan (con caché de 30 min).
const newsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiadas peticiones de novedades. Esperá unos minutos.' }
});

// Los webhooks también son llamados desde internet; un tope amplio evita abuso.
const webhookLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiadas peticiones al webhook.' }
});

app.use('/api', apiLimiter);
app.use('/api/auth', authLimiter);
app.use('/api/animes/import', importLimiter);
app.use('/api/animes/refresh-covers', coversLimiter);
app.use('/api/animes/search', searchLimiter);
app.use('/api/animes/news', newsLimiter);
app.use('/api/billing/webhook', webhookLimiter);

app.use((req, res, next) => {
  if (process.env.NODE_ENV !== 'test') {
    logger.info(`${req.method} ${req.path}`);
  }
  next();
});

// ============================================
// HEALTH CHECK
// ============================================
const dbState = {
  ready: false,
  initializing: false,
  attempts: 0,
  lastError: null,
  lastAttemptAt: null
};
const DB_RETRY_MS = Number(process.env.DB_RETRY_MS) || 15000;

app.get('/ping', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: Math.floor(process.uptime()) + 's',
    db: dbState.ready ? 'ready' : 'unavailable',
    pushConfigured: isPushConfigured(),
    emailConfigured: isEmailConfigured(),
    schedulerRunning: isSchedulerRunning()
  });
});

app.get('/health', (req, res) => {
  const healthy = dbState.ready && missingEnv.length === 0;
  // Endpoint público: no expone nombres de variables faltantes, errores de
  // conexión (podrían incluir DB_HOST) ni detalles internos.
  res.status(healthy ? 200 : 503).json({
    status: healthy ? 'ok' : 'degraded',
    commit: process.env.RENDER_GIT_COMMIT || process.env.GIT_COMMIT || 'unknown',
    uptime: Math.floor(process.uptime()) + 's',
    db: {
      ready: dbState.ready,
      initializing: dbState.initializing
    },
    push: {
      configured: isPushConfigured(),
      schedulerRunning: isSchedulerRunning()
    },
    email: {
      configured: isEmailConfigured()
    }
  });
});

// ============================================
// RUTAS
// ============================================
app.get('/', (req, res) => {
  res.json({
    message: 'API de Ryoiki funcionando',
    version: '2.0.0',
    commit: process.env.RENDER_GIT_COMMIT || process.env.GIT_COMMIT || 'unknown',
    db: dbState.ready ? 'ready' : 'unavailable',
    features: ['auth', 'animes', 'import', 'refresh-covers', 'search', 'news', 'schedules', 'push', 'ratings', 'streaming', 'profile', 'billing', 'social', 'clubs', 'club-posts', 'club-chat', 'club-invitations', 'notifications', 'ads', 'lists', 'internal-cron'],
    endpoints: {
      auth: '/api/auth',
      animes: '/api/animes',
      import: '/api/animes/import',
      refreshCovers: '/api/animes/refresh-covers',
      search: '/api/animes/search',
      news: '/api/animes/news',
      schedules: '/api/schedules',
      push: '/api/push',
      social: '/api/social',
      clubs: '/api/clubs',
      clubPosts: '/api/clubs/:id/posts',
      clubChat: '/api/clubs/:id/messages',
      clubInvitations: '/api/clubs/invitations',
      notifications: '/api/notifications',
      internal: '/api/internal/run-scheduler',
      ads: '/api/ads',
      lists: '/api/lists'
    }
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/animes', animeRoutes);
app.use('/api/schedules', scheduleRoutes);
app.use('/api/push', pushRoutes);
app.use('/api/streaming', streamingRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/billing', billingRoutes);
app.use('/api/social', socialRoutes);
app.use('/api/clubs', clubRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/internal', internalRoutes);
app.use('/api/ads', adsRoutes);
app.use('/api/lists', listRoutes);

app.use((req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});

// ============================================
// MANEJO DE ERRORES GLOBAL
// ============================================
app.use((err, req, res, next) => {
  if (process.env.NODE_ENV !== 'test') {
    logger.error('❌ Error:', err.message);
  }

  if (err.message === 'Origen no permitido por CORS') {
    return res.status(403).json({ error: err.message });
  }

  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'El cuerpo de la petición es demasiado grande (máximo 4 MB)' });
  }

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ error: 'JSON inválido en el cuerpo de la petición' });
  }

  const dbErrorCodes = [
    'ENOTFOUND',
    'ECONNREFUSED',
    'ETIMEDOUT',
    'ECONNRESET',
    'PROTOCOL_CONNECTION_LOST',
    'ER_ACCESS_DENIED_ERROR'
  ];
  if (dbErrorCodes.includes(err.code)) {
    return res.status(503).json({ error: 'Base de datos no disponible. Intentá nuevamente más tarde.' });
  }

  res.status(500).json({ error: 'Error interno del servidor' });
});

module.exports = { app, dbState, missingEnv, allowedOrigins, DB_RETRY_MS };
