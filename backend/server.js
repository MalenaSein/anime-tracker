const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

// ============================================
// VALIDACIÓN DE VARIABLES DE ENTORNO
// ============================================
const REQUIRED_ENV = ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME'];
const missingEnv = REQUIRED_ENV.filter((key) => !process.env[key]);

if (missingEnv.length > 0) {
  console.error('💥 Faltan variables de entorno obligatorias:', missingEnv.join(', '));
  console.error('   Revisá backend/.env.example. El servidor arrancará en modo degradado.');
}

// JWT_SECRET solo es necesario para los usuarios legacy (token propio).
// Si falta, Firebase sigue funcionando y la app no se cae al arrancar.
if (!process.env.JWT_SECRET) {
  console.warn('⚠️ JWT_SECRET no configurado. La autenticación JWT legacy quedará deshabilitada.');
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
const initDatabase = require('./initDatabase');
const { scheduleNotifications } = require('./jobs/notificationScheduler');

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
  'https://malenasein.github.io'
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
  limit: '2mb',
  verify: (req, res, buf) => {
    if (req.originalUrl.startsWith('/api/billing/webhook')) {
      req.rawBody = buf;
    }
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
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiadas actualizaciones de portadas. Esperá unos minutos.' }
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
app.use('/api/billing/webhook', webhookLimiter);

app.use((req, res, next) => {
  console.log(`${req.method} ${req.path}`);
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
    db: dbState.ready ? 'ready' : 'unavailable'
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
    }
  });
});

// ============================================
// RUTAS
// ============================================
app.get('/', (req, res) => {
  res.json({
    message: 'API de Anime Tracker funcionando',
    version: '2.0.0',
    commit: process.env.RENDER_GIT_COMMIT || process.env.GIT_COMMIT || 'unknown',
    db: dbState.ready ? 'ready' : 'unavailable',
    features: ['auth', 'animes', 'import', 'refresh-covers', 'schedules', 'push', 'ratings', 'streaming', 'profile', 'billing', 'social', 'clubs', 'club-posts', 'club-chat', 'notifications'],
    endpoints: {
      auth: '/api/auth',
      animes: '/api/animes',
      import: '/api/animes/import',
      refreshCovers: '/api/animes/refresh-covers',
      schedules: '/api/schedules',
      push: '/api/push',
      social: '/api/social',
      clubs: '/api/clubs',
      clubPosts: '/api/clubs/:id/posts',
      clubChat: '/api/clubs/:id/messages',
      notifications: '/api/notifications'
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

app.use((req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});

// ============================================
// MANEJO DE ERRORES GLOBAL
// ============================================
app.use((err, req, res, next) => {
  console.error('❌ Error:', err.message);

  if (err.message === 'Origen no permitido por CORS') {
    return res.status(403).json({ error: err.message });
  }

  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'El cuerpo de la petición es demasiado grande (máximo 2 MB)' });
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

// ============================================
// INICIAR EL SERVIDOR
// ============================================
const PORT = process.env.PORT || 3001;

function describeDbError(error) {
  if (error.code === 'ENOTFOUND') {
    return `DB_HOST "${process.env.DB_HOST}" no existe en DNS (ENOTFOUND). ` +
      'El servicio de MySQL/Aiven probablemente fue eliminado o cambió de host; actualizá DB_HOST en Render.';
  }
  return error.message;
}

async function initializeDatabase() {
  if (missingEnv.length > 0) {
    dbState.lastError = `Faltan variables de entorno: ${missingEnv.join(', ')}`;
    return;
  }

  if (dbState.initializing) return;
  dbState.initializing = true;
  dbState.attempts += 1;
  dbState.lastAttemptAt = new Date().toISOString();

  try {
    await initDatabase();
    dbState.ready = true;
    dbState.lastError = null;
    scheduleNotifications();
  } catch (error) {
    dbState.ready = false;
    dbState.lastError = describeDbError(error);

    console.error(`❌ No se pudo inicializar la base de datos (intento ${dbState.attempts}):`);
    console.error(`   ${dbState.lastError}`);
    console.error(`   Reintentando en ${Math.round(DB_RETRY_MS / 1000)}s. El servidor HTTP sigue activo.`);

    setTimeout(initializeDatabase, DB_RETRY_MS).unref?.();
  } finally {
    dbState.initializing = false;
  }
}

function startServer() {
  app.listen(PORT, () => {
    console.log('');
    console.log('╔═══════════════════════════════════════╗');
    console.log('🚀 Servidor corriendo en puerto', PORT);
    console.log('🔗 URL:', `http://localhost:${PORT}`);
    console.log('📧 Sistema de notificaciones: se activa cuando la DB esté lista');
    console.log('╚═══════════════════════════════════════╝');
    console.log('');
  });

  initializeDatabase();
}

startServer();