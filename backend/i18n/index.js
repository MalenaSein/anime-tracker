const es = require('./locales/es.json');
const en = require('./locales/en.json');

const DICTIONARIES = { es, en };
const SUPPORTED_LANGUAGES = ['es', 'en'];
const DEFAULT_LANGUAGE = 'es';

function normalizeLanguage(value) {
  if (typeof value !== 'string') return DEFAULT_LANGUAGE;
  // Accept-Language puede venir como "en-US,en;q=0.9": tomamos el primer idioma.
  const first = value.split(',')[0].trim().toLowerCase();
  if (!first) return DEFAULT_LANGUAGE;
  const base = first.split(/[-_]/)[0];
  return SUPPORTED_LANGUAGES.includes(base) ? base : DEFAULT_LANGUAGE;
}

// Prioridad: idioma del usuario (si está en req.user) → header Accept-Language → default.
function resolveLanguage(req) {
  const fromUser = req && req.user && req.user.language;
  if (fromUser) return normalizeLanguage(fromUser);
  const header = req && req.headers && req.headers['accept-language'];
  return normalizeLanguage(header);
}

function getByPath(object, path) {
  return path.split('.').reduce((acc, key) => {
    if (acc && typeof acc === 'object' && key in acc) return acc[key];
    return undefined;
  }, object);
}

function interpolate(template, params) {
  if (typeof template !== 'string' || !params) return template;
  return template.replace(/\{(\w+)\}/g, (match, key) => (
    params[key] !== undefined && params[key] !== null ? String(params[key]) : match
  ));
}

function t(language, key, params) {
  const lang = normalizeLanguage(language);
  let value = getByPath(DICTIONARIES[lang], key);

  if (value && typeof value === 'object' && params && params.count !== undefined) {
    value = value[Number(params.count) === 1 ? 'one' : 'other'];
  }

  if (value === undefined) {
    value = getByPath(DICTIONARIES[DEFAULT_LANGUAGE], key);
    if (value && typeof value === 'object' && params && params.count !== undefined) {
      value = value[Number(params.count) === 1 ? 'one' : 'other'];
    }
  }

  if (value === undefined) return key;

  return interpolate(value, params);
}

module.exports = {
  t,
  resolveLanguage,
  normalizeLanguage,
  SUPPORTED_LANGUAGES,
  DEFAULT_LANGUAGE
};
