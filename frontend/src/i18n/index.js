import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import es from './locales/es.json';
import en from './locales/en.json';

const DICTIONARIES = { es, en };

export const SUPPORTED_LANGUAGES = ['es', 'en'];
export const DEFAULT_LANGUAGE = 'es';

// Etiquetas BCP-47 para Intl (fechas, números).
const LOCALE_TAGS = { es: 'es-AR', en: 'en-US' };

export const LANGUAGE_LABELS = {
  es: 'Español',
  en: 'English'
};

export function normalizeLanguage(value) {
  if (typeof value !== 'string') return DEFAULT_LANGUAGE;
  const lower = value.trim().toLowerCase();
  if (!lower) return DEFAULT_LANGUAGE;
  const base = lower.split(/[-_]/)[0];
  return SUPPORTED_LANGUAGES.includes(base) ? base : DEFAULT_LANGUAGE;
}

// Detecta el idioma inicial: preferencia guardada → idioma del navegador → default.
export function detectLanguage() {
  try {
    const stored = localStorage.getItem('language');
    if (stored) return normalizeLanguage(stored);
  } catch {
    // localStorage puede no estar disponible (modo privado).
  }
  if (typeof navigator !== 'undefined' && navigator.language) {
    return normalizeLanguage(navigator.language);
  }
  return DEFAULT_LANGUAGE;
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

// Resuelve una clave con fallback a español y a la propia clave.
export function translate(language, key, params) {
  const lang = normalizeLanguage(language);
  let value = getByPath(DICTIONARIES[lang], key);

  // Pluralización simple: value = { one, other } y params.count definido.
  if (value && typeof value === 'object' && params && params.count !== undefined) {
    const form = Number(params.count) === 1 ? 'one' : 'other';
    value = value[form];
  }

  if (value === undefined) {
    value = getByPath(DICTIONARIES[DEFAULT_LANGUAGE], key);
    if (value && typeof value === 'object' && params && params.count !== undefined) {
      const form = Number(params.count) === 1 ? 'one' : 'other';
      value = value[form];
    }
  }

  if (value === undefined) return key;

  return interpolate(value, params);
}

const I18nContext = createContext(null);

export function I18nProvider({ children, initialLanguage, persistLanguage }) {
  const [language, setLanguageState] = useState(() => normalizeLanguage(initialLanguage || detectLanguage()));

  // El perfil del usuario llega async (authAPI.me): sincronizamos al recibirlo.
  useEffect(() => {
    if (initialLanguage) setLanguageState(normalizeLanguage(initialLanguage));
  }, [initialLanguage]);

  useEffect(() => {
    document.documentElement.setAttribute('lang', language);
    try {
      localStorage.setItem('language', language);
    } catch {
      // ignorar cuota / modo privado
    }
  }, [language]);

  const setLanguage = useCallback((next) => {
    const normalized = normalizeLanguage(next);
    setLanguageState(normalized);
    if (typeof persistLanguage === 'function') {
      Promise.resolve(persistLanguage(normalized)).catch(() => {
        // Si falla persistir en la cuenta, el cambio local ya se aplicó.
      });
    }
  }, [persistLanguage]);

  const t = useCallback((key, params) => translate(language, key, params), [language]);

  const value = useMemo(() => {
    const tag = LOCALE_TAGS[language] || LOCALE_TAGS[DEFAULT_LANGUAGE];

    const formatDate = (input, options) => {
      const date = input instanceof Date ? input : new Date(input);
      if (Number.isNaN(date.getTime())) return '';
      return date.toLocaleDateString(tag, options || { day: '2-digit', month: 'short', year: 'numeric' });
    };

    const formatTime = (input, options) => {
      const date = input instanceof Date ? input : new Date(input);
      if (Number.isNaN(date.getTime())) return '';
      return date.toLocaleTimeString(tag, options || { hour: '2-digit', minute: '2-digit' });
    };

    const formatDateTime = (input, options) => {
      const date = input instanceof Date ? input : new Date(input);
      if (Number.isNaN(date.getTime())) return '';
      return date.toLocaleString(tag, options || { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    };

    const formatNumber = (input, options) => {
      const number = Number(input);
      if (Number.isNaN(number)) return '';
      return number.toLocaleString(tag, options);
    };

    return {
      language,
      locale: tag,
      t,
      setLanguage,
      formatDate,
      formatTime,
      formatDateTime,
      formatNumber
    };
  }, [language, t, setLanguage]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

// Hook principal. Fuera del provider devuelve un traductor con el idioma default
// para no romper tests ni renderizados aislados. El objeto es estable (useMemo)
// para no disparar efectos que dependan de `t`.
export function useI18n() {
  const context = useContext(I18nContext);
  const fallback = useMemo(() => {
    const tag = LOCALE_TAGS[DEFAULT_LANGUAGE];
    const toDate = (input) => (input instanceof Date ? input : new Date(input));
    return {
      language: DEFAULT_LANGUAGE,
      locale: tag,
      t: (key, params) => translate(DEFAULT_LANGUAGE, key, params),
      setLanguage: () => {},
      formatDate: (input, options) => {
        const date = toDate(input);
        return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(tag, options);
      },
      formatTime: (input, options) => {
        const date = toDate(input);
        return Number.isNaN(date.getTime()) ? '' : date.toLocaleTimeString(tag, options);
      },
      formatDateTime: (input, options) => {
        const date = toDate(input);
        return Number.isNaN(date.getTime()) ? '' : date.toLocaleString(tag, options);
      },
      formatNumber: (input, options) => {
        const number = Number(input);
        return Number.isNaN(number) ? '' : number.toLocaleString(tag, options);
      }
    };
  }, []);

  return context || fallback;
}

export default useI18n;
