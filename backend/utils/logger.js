// ============================================
// LOGGER CON NIVELES
// ============================================
// Reemplaza los console.* dispersos por salida estructurada y con nivel.
// Niveles (de menor a mayor severidad): debug < info < warn < error.
//
// Configuración:
//   LOG_LEVEL       nivel mínimo a emitir (default: 'info'; 'silent' apaga todo)
//   NODE_ENV=test   silencia todo salvo LOG_LEVEL explícito
//   LOG_TIMESTAMPS  'false' desactiva el prefijo de fecha/hora
//
// Uso:
//   const logger = require('../utils/logger');
//   logger.info('Servidor arriba');
//   logger.error('Falló algo:', error.message);

const util = require('util');

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 100 };

function resolveLevel() {
  if (process.env.LOG_LEVEL) {
    const configured = process.env.LOG_LEVEL.toLowerCase();
    if (configured in LEVELS) return configured;
  }
  if (process.env.NODE_ENV === 'test') return 'silent';
  return 'info';
}

const currentLevel = resolveLevel();
const withTimestamps = process.env.LOG_TIMESTAMPS !== 'false';

function shouldLog(level) {
  return LEVELS[level] >= LEVELS[currentLevel];
}

function formatArgs(args) {
  return util.format(...args);
}

function emit(level, args) {
  if (!shouldLog(level)) return;

  const stream = level === 'error' || level === 'warn' ? process.stderr : process.stdout;
  const prefix = withTimestamps ? `[${new Date().toISOString()}] ` : '';
  const tag = level.toUpperCase();
  stream.write(`${prefix}[${tag}] ${formatArgs(args)}\n`);
}

module.exports = {
  debug: (...args) => emit('debug', args),
  info: (...args) => emit('info', args),
  warn: (...args) => emit('warn', args),
  error: (...args) => emit('error', args),
  level: currentLevel
};
