// ============================================
// PERSISTENCIA DE NAVEGACIÓN
// ============================================
// Representa la ubicación del usuario en la SPA con la URL (query params) y
// permite restaurarla al recargar. La sección "animes" es la vista por defecto
// y no se escribe en la URL para mantenerla limpia.

export const NAV_SECTIONS = [
  'animes',
  'calendar',
  'statistics',
  'search',
  'profile',
  'friends',
  'clubs'
];

export const ANIME_TABS = ['viendo', 'por_ver', 'completado', 'abandonado'];
export const DEFAULT_TAB = 'viendo';
export const DEFAULT_SECTION = 'animes';

// Claves de la URL que administra este módulo.
export const NAV_QUERY_KEYS = ['view', 'social', 'tab', 'club', 'chat'];

// Claves de sessionStorage usadas para conservar subestados de navegación
// (sobreviven a la recarga, se limpian al cerrar la pestaña y al cerrar sesión).
export const CALENDAR_DAY_KEY = 'animeTracker:calendarDay';
export const NAV_STORAGE_KEYS = [CALENDAR_DAY_KEY];

export const readStoredDay = () => {
  try {
    const raw = window.sessionStorage.getItem(CALENDAR_DAY_KEY);
    if (raw === null) return null;
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed >= 0 && parsed <= 6 ? parsed : null;
  } catch {
    return null;
  }
};

export const writeStoredDay = (day) => {
  try {
    window.sessionStorage.setItem(CALENDAR_DAY_KEY, String(day));
  } catch {
    // sessionStorage puede no estar disponible (modo privado): se ignora.
  }
};

// Limpia la navegación persistida para no filtrarla a otro usuario tras
// cerrar sesión.
export const clearNavStorage = () => {
  NAV_STORAGE_KEYS.forEach((key) => {
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      // ignorar
    }
  });
};

export const clearNavUrl = () => {
  window.history.replaceState({}, '', `${window.location.pathname}${window.location.hash}`);
};


const toPositiveInt = (value) => {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};

const sectionFromParams = ({ view, social }) => {
  if (view === 'clubs' || social === 'clubs') return 'clubs';
  if (view === 'calendar') return 'calendar';
  if (view === 'statistics') return 'statistics';
  if (view === 'search') return 'search';
  if (view === 'profile') return 'profile';
  if (view === 'friends' || social === 'friends' || social === 'watch-party') return 'friends';
  if (view === 'animes') return 'animes';
  return DEFAULT_SECTION;
};

// Lee la ubicación actual desde el query string. Acepta tanto los enlaces
// nuevos (?view=friends&tab=completado) como los deep-links legacy que genera
// el backend (?view=clubs&club=1, ?view=calendar, ?social=friends&chat=2).
export const parseNavState = (search = '') => {
  const params = new URLSearchParams(search || '');
  const section = sectionFromParams({
    view: params.get('view'),
    social: params.get('social')
  });

  const tabParam = params.get('tab');

  return {
    section,
    tab: ANIME_TABS.includes(tabParam) ? tabParam : DEFAULT_TAB,
    club: toPositiveInt(params.get('club')),
    chat: toPositiveInt(params.get('chat'))
  };
};

// Construye el query string de navegación, preservando cualquier otro
// parámetro que venga en `baseSearch` (por ejemplo `billing`).
export const buildNavQuery = (state = {}, baseSearch = '') => {
  const params = new URLSearchParams(baseSearch || '');
  NAV_QUERY_KEYS.forEach((key) => params.delete(key));

  const section = state.section || DEFAULT_SECTION;

  if (section !== DEFAULT_SECTION) params.set('view', section);
  if (state.tab && state.tab !== DEFAULT_TAB) params.set('tab', state.tab);
  if (section === 'clubs' && state.club) params.set('club', String(state.club));
  if (section === 'friends' && state.chat) params.set('chat', String(state.chat));

  return params.toString();
};

export const buildNavUrl = (state = {}, baseSearch = '') => {
  const query = buildNavQuery(state, baseSearch);
  return `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
};
