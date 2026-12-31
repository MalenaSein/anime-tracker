import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import Dashboard from './Dashboard';
import { animeAPI } from '../services/api';

jest.mock('../services/api', () => ({
  animeAPI: {
    getAll: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    importMany: jest.fn(),
    refreshCovers: jest.fn()
  },
  streamingAPI: { set: jest.fn() },
  billingAPI: { sync: jest.fn() }
}));

jest.mock('../hooks/useEntitlements', () => () => ({
  entitlements: {},
  loading: false,
  refresh: jest.fn()
}));

jest.mock('../components/AnimeCard', () => () => null);
jest.mock('../components/AddAnimeModal', () => () => null);
jest.mock('../components/ImportAnimeModal', () => () => null);
jest.mock('../components/SeasonModal', () => () => null);
jest.mock('../components/Navbar', () => () => null);
jest.mock('../components/Filters', () => () => null);
jest.mock('../components/Statistics', () => () => require('react').createElement('div', { 'data-view': 'statistics' }));
jest.mock('../components/ScheduleCalendar', () => () => require('react').createElement('div', { 'data-view': 'calendar' }));
jest.mock('../components/MusicPlayer', () => () => null);
jest.mock('../components/MobileNav', () => (props) => require('react').createElement(
  'div',
  { 'data-mobile-nav': true, 'data-mobile-social': String(Boolean(props.showSocial)) },
  require('react').createElement('button', { onClick: props.onOpenFriends }, 'Social móvil')
));
jest.mock('../components/SearchAnime', () => () => require('react').createElement('div', { 'data-view': 'search' }));
jest.mock('../components/AnimeListsModal', () => () => null);
jest.mock('../components/DesktopSideAd', () => () => null);
jest.mock('../components/InlineAd', () => () => null);
jest.mock('./ProfilePage', () => () => require('react').createElement('div', { 'data-view': 'profile' }));
jest.mock('./SettingsPage', () => () => null);
jest.mock('./FriendsPage', () => () => require('react').createElement('div', { 'data-view': 'friends' }));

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

async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function findButton(text) {
  return Array.from(container.querySelectorAll('button'))
    .find((button) => button.textContent.includes(text));
}

function renderDashboard() {
  mount(<Dashboard user={{ username: 'ana', email: 'ana@example.com' }} onLogout={jest.fn()} />);
}

beforeEach(() => {
  window.history.replaceState({}, '', '/');
  animeAPI.getAll.mockResolvedValue([]);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.clearAllMocks();
});

test('restaura la vista de Calendario al recargar con ?view=calendar', async () => {
  window.history.replaceState({}, '', '/?view=calendar');
  renderDashboard();
  await flush();

  expect(container.querySelector('[data-view="calendar"]')).not.toBeNull();
});

test('restaura la categoría Completados al recargar con ?tab=completado', async () => {
  window.history.replaceState({}, '', '/?tab=completado');
  renderDashboard();
  await flush();

  expect(container.querySelector('.mobile-list-title').textContent).toBe('Completados');
});

test('restaura Amigos en la subsección Clubes con ?view=clubs&club=3', async () => {
  window.history.replaceState({}, '', '/?view=clubs&club=3');
  renderDashboard();
  await flush();

  expect(container.querySelector('[data-view="friends"]')).not.toBeNull();
  expect(window.location.search).toContain('view=clubs');
  expect(window.location.search).toContain('club=3');
});

test('escribe la ubicación en la URL al navegar a Novedades y a Calendario', async () => {
  renderDashboard();
  await flush();

  act(() => {
    findButton('Novedades').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  expect(container.querySelector('[data-view="search"]')).not.toBeNull();
  expect(window.location.search).toContain('view=search');

  act(() => {
    findButton('Calendario').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  expect(container.querySelector('[data-view="calendar"]')).not.toBeNull();
  expect(window.location.search).toContain('view=calendar');
});

test('conserva la categoría de animes en la URL', async () => {
  renderDashboard();
  await flush();

  act(() => {
    findButton('Abandonados').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  expect(window.location.search).toContain('tab=abandonado');
});

test('marca Social como activo en la barra móvil al abrir Amigos o Clubes', async () => {
  renderDashboard();
  await flush();

  expect(container.querySelector('[data-mobile-nav]').getAttribute('data-mobile-social')).toBe('false');

  act(() => {
    findButton('Social móvil').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  expect(container.querySelector('[data-mobile-nav]').getAttribute('data-mobile-social')).toBe('true');
  expect(window.location.search).toContain('view=friends');
});

test('restaura Social activo en la barra móvil al recargar en Clubes', async () => {
  window.history.replaceState({}, '', '/?view=clubs');
  renderDashboard();
  await flush();

  expect(container.querySelector('[data-mobile-nav]').getAttribute('data-mobile-social')).toBe('true');
});
