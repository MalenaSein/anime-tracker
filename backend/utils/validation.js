const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// usuarios.email es VARCHAR(100); más allá de eso MySQL falla/trunca en modo
// estricto, así que la validación acota la longitud antes de llegar a la DB.
const EMAIL_MAX_LENGTH = 100;

const ESTADOS_ANIME = ['viendo', 'completado', 'abandonado', 'por_ver'];
const MINUTOS_VALIDOS = [0, 15, 30, 45];

const isNonEmptyString = (value) =>
  typeof value === 'string' && value.trim().length > 0;

const isValidEmail = (value) =>
  typeof value === 'string'
  && value.trim().length <= EMAIL_MAX_LENGTH
  && EMAIL_REGEX.test(value.trim());

const toInteger = (value) => {
  if (typeof value === 'boolean') return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  const number = Number(value);
  return Number.isInteger(number) ? number : null;
};

const isValidEstado = (value) => ESTADOS_ANIME.includes(value);

// Calificación general del anime: 0 significa "sin calificar" (por eso el
// rango es 0–5). Las calificaciones por episodio/temporada exigen 1–5
// (ver parseCalificacion en ratingController).
const isValidRating = (value) => {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string' && value.trim() === '') return false;
  const number = Number(value);
  return Number.isInteger(number) && number >= 0 && number <= 5;
};

const isValidMinute = (value) => MINUTOS_VALIDOS.includes(Number(value));

const isValidHttpsUrl = (value) => {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 500) return false;
  try {
    const url = new URL(trimmed);
    return url.protocol === 'https:' && Boolean(url.hostname);
  } catch {
    return false;
  }
};

module.exports = {
  ESTADOS_ANIME,
  MINUTOS_VALIDOS,
  isNonEmptyString,
  isValidEmail,
  toInteger,
  isValidEstado,
  isValidRating,
  isValidMinute,
  isValidHttpsUrl
};