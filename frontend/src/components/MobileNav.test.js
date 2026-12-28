import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import MobileNav from './MobileNav';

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
    showSocial: false,
    showSearch: false,
    showProfile: false,
    onSelectTab: jest.fn(),
    onShowSchedule: jest.fn(),
    onOpenProfile: jest.fn(),
    onOpenFriends: jest.fn(),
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

test('MobileNav muestra Animes, Social, Calendario y Perfil sin hoja Menú', () => {
  const props = renderNav();
  const labels = Array.from(container.querySelectorAll('.mobile-bottom-nav .mobile-nav-btn'))
    .map((button) => button.textContent.trim());

  expect(labels).toEqual(['Animes', 'Social', 'Calendario', 'Perfil']);
  expect(container.textContent).not.toContain('Estadísticas');
  expect(container.textContent).not.toContain('Configuración');
  expect(container.textContent).not.toContain('Cerrar sesión');

  act(() => {
    findButton('Animes').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  expect(props.onSelectTab).toHaveBeenCalledWith('viendo');
});

test('MobileNav: Perfil navega y muestra ícono genérico si no hay foto', () => {
  const props = renderNav();

  const profileButton = findButton('Perfil');
  expect(profileButton.getAttribute('aria-label')).toBe('Perfil');
  expect(profileButton.querySelector('.mobile-nav-avatar img')).toBeNull();
  expect(profileButton.querySelector('.mobile-nav-avatar svg')).not.toBeNull();

  act(() => {
    profileButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  expect(props.onOpenProfile).toHaveBeenCalledTimes(1);
});

test('MobileNav: Perfil muestra la foto de la usuaria y estado activo', () => {
  renderNav({
    user: { username: 'ana', avatarUrl: 'https://cdn.example/ana.png' },
    showProfile: true
  });

  const profileButton = findButton('Perfil');
  const image = profileButton.querySelector('.mobile-nav-avatar img');
  expect(image).not.toBeNull();
  expect(image.getAttribute('src')).toBe('https://cdn.example/ana.png');
  expect(profileButton.classList.contains('is-active')).toBe(true);
  expect(profileButton.getAttribute('aria-current')).toBe('page');
});

test('MobileNav: al tocar Social abre directamente amigos y Calendario navega', () => {
  const props = renderNav();

  act(() => {
    findButton('Social').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  expect(container.textContent).not.toContain('Amigos y clubes');
  expect(props.onOpenFriends).toHaveBeenCalledTimes(1);

  act(() => {
    findButton('Calendario').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  expect(props.onShowSchedule).toHaveBeenCalledTimes(1);
});

test('MobileNav: Animes permanece activo durante la vista Buscar', () => {
  renderNav({ isListTab: false, showSearch: true });

  const animesButton = findButton('Animes');
  expect(animesButton.classList.contains('is-active')).toBe(true);
  expect(animesButton.getAttribute('aria-current')).toBe('page');
});

test('MobileNav: Social queda activo en Amigos y Clubes', () => {
  renderNav({ isListTab: false, showSocial: true });

  const socialButton = findButton('Social');
  expect(socialButton.classList.contains('is-active')).toBe(true);
  expect(socialButton.getAttribute('aria-current')).toBe('page');
});
