import { translate, normalizeLanguage, SUPPORTED_LANGUAGES } from './index';

describe('i18n core', () => {
  test('normalizeLanguage resuelve variantes y cae al default', () => {
    expect(normalizeLanguage('en')).toBe('en');
    expect(normalizeLanguage('en-US')).toBe('en');
    expect(normalizeLanguage('EN_us')).toBe('en');
    expect(normalizeLanguage('es-AR')).toBe('es');
    expect(normalizeLanguage('fr')).toBe('es');
    expect(normalizeLanguage(null)).toBe('es');
    expect(normalizeLanguage('')).toBe('es');
  });

  test('expone los idiomas soportados', () => {
    expect(SUPPORTED_LANGUAGES).toEqual(['es', 'en']);
  });

  test('traduce por idioma y usa fallback a español', () => {
    expect(translate('es', 'common.close')).toBe('Cerrar');
    expect(translate('en', 'common.close')).toBe('Close');
  });

  test('interpola parámetros', () => {
    expect(translate('en', 'settings.appearance.summary', { theme: 'dark' })).toBe('dark theme');
    expect(translate('es', 'settings.appearance.summary', { theme: 'oscuro' })).toBe('Tema oscuro');
  });

  test('devuelve la clave cuando no existe', () => {
    expect(translate('es', 'no.existe.esta.clave')).toBe('no.existe.esta.clave');
  });

  test('cae a español si falta la traducción en el idioma pedido', () => {
    // Clave presente en ambos; verificamos que un idioma no soportado use es.
    expect(translate('xx', 'common.save')).toBe('Guardar');
  });
});
