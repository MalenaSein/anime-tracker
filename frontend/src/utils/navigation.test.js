import { parseNavState, buildNavQuery } from './navigation';

describe('parseNavState', () => {
  test('sin parámetros devuelve la vista de animes en Viendo', () => {
    expect(parseNavState('')).toEqual({ section: 'animes', tab: 'viendo', club: null, chat: null });
  });

  test('lee la sección y la categoría nuevas', () => {
    expect(parseNavState('?view=friends&tab=completado')).toEqual({
      section: 'friends',
      tab: 'completado',
      club: null,
      chat: null
    });
  });

  test('soporta los deep-links legacy del backend', () => {
    expect(parseNavState('?view=clubs&club=7')).toMatchObject({ section: 'clubs', club: 7 });
    expect(parseNavState('?view=calendar')).toMatchObject({ section: 'calendar' });
    expect(parseNavState('?social=friends&chat=3')).toMatchObject({ section: 'friends', chat: 3 });
    expect(parseNavState('?social=watch-party&party=9')).toMatchObject({ section: 'friends' });
  });

  test('ignora categorías inválidas y normaliza los ids', () => {
    expect(parseNavState('?tab=inventado&club=abc&chat=-2')).toEqual({
      section: 'animes',
      tab: 'viendo',
      club: null,
      chat: null
    });
  });
});

describe('buildNavQuery', () => {
  test('omite los valores por defecto', () => {
    expect(buildNavQuery({ section: 'animes', tab: 'viendo' })).toBe('');
  });

  test('escribe sección, categoría, club y chat', () => {
    const params = new URLSearchParams(buildNavQuery({ section: 'clubs', tab: 'completado', club: 4 }));
    expect(params.get('view')).toBe('clubs');
    expect(params.get('tab')).toBe('completado');
    expect(params.get('club')).toBe('4');
    expect(params.get('chat')).toBeNull();
  });

  test('preserva otros parámetros y descarta los de navegación viejos', () => {
    const params = new URLSearchParams(
      buildNavQuery({ section: 'calendar' }, '?billing=success&view=clubs&club=1')
    );
    expect(params.get('billing')).toBe('success');
    expect(params.get('view')).toBe('calendar');
    expect(params.get('club')).toBeNull();
  });
});
