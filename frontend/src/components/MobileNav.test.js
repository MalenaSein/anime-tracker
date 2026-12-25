import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import MobileNav from './MobileNav';

jest.mock('../hooks/useTheme', () => ({
  useTheme: () => ({ theme: 'light', setTheme: jest.fn(), toggleTheme: jest.fn() })
}));

jest.mock('./NotificationButton', () => () => <div data-testid="notification-button" />);

global.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

function mount(element) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root.render(element);
  });
}

function renderNav(overrides = {}) {
  const props = {
    user: { username: 'ana', email: 'ana@example.com' },
    isListTab: true,
    showStatistics: false,
    showSchedule: false,
    showClubs: false,
    onSelectTab: jest.fn(),
    onShowSchedule: jest.fn(),
    onOpenProfile: jest.fn(),
    onOpenSocial: jest.fn(),
    onOpenClubs: jest.fn(),
    onLogout: jest.fn(),
    ...overrides
  };
  mount(<MobileNav {...props} />);
  return props;
}

function findButton(text) {
  return Array.from(container.querySelectorAll('button'))
    .find((button) => button.textContent.includes(text));
}

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.clearAllMocks();
});

test('MobileNav muestra Animes, Social, Calendario y Menú sin Estadísticas', () => {
  const props = renderNav();
  const labels = Array.from(container.querySelectorAll('.mobile-bottom-nav .mobile-nav-btn'))
    .map((button) => button.textContent.trim());

  expect(labels).toEqual(['Animes', 'Social', 'Calendario', 'Menú']);
  expect(container.textContent).not.toContain('Estadísticas');

  act(() => {
    findButton('Animes').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  expect(props.onSelectTab).toHaveBeenCalledWith('viendo');
});

test('MobileNav abre una hoja Social con accesos a Amigos y Clubes', () => {
  const props = renderNav();

  act(() => {
    findButton('Social').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  expect(container.textContent).toContain('Amigos y clubes');
  expect(container.textContent).toContain('Amigos');
  expect(container.textContent).toContain('Clubes');

  act(() => {
    findButton('Amigos').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  expect(props.onOpenSocial).toHaveBeenCalledTimes(1);

  act(() => {
    findButton('Social').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  act(() => {
    findButton('Clubes').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  expect(props.onOpenClubs).toHaveBeenCalledTimes(1);
});

test('MobileNav: el menú no duplica Amigos/Clubes ni tema/notificaciones y ofrece Configuración', () => {
  renderNav();

  act(() => {
    findButton('Menú').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  expect(container.textContent).toContain('Configuración');
  expect(container.textContent).toContain('Cerrar sesión');
  // Amigos/Clubes viven en la barra inferior (hoja Social), no en el menú.
  expect(container.textContent).not.toContain('Amigos');
  expect(container.textContent).not.toContain('Clubes');
  // Tema y notificaciones se movieron a Configuración.
  expect(container.textContent).not.toContain('Claro');
  expect(container.textContent).not.toContain('Oscuro');
  expect(container.textContent).not.toContain('Notificaciones');
});
