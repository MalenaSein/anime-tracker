const DB_ERROR_CODES = [
  'ENOTFOUND',
  'ECONNREFUSED',
  'ETIMEDOUT',
  'ECONNRESET',
  'PROTOCOL_CONNECTION_LOST',
  'ER_ACCESS_DENIED_ERROR',
  'PROTOCOL_ENQUEUE_AFTER_FATAL_ERROR',
  'ER_CON_COUNT_ERROR',
  'POOL_CLOSED'
];

const isDbUnavailableError = (error) =>
  Boolean(error && typeof error.code === 'string' && DB_ERROR_CODES.includes(error.code));

const sendDbErrorOr500 = (res, error, fallback = 'Error interno del servidor') => {
  if (isDbUnavailableError(error)) {
    return res.status(503).json({ error: 'Base de datos no disponible. Intentá nuevamente más tarde.' });
  }
  return res.status(500).json({ error: fallback });
};

module.exports = {
  DB_ERROR_CODES,
  isDbUnavailableError,
  sendDbErrorOr500
};
