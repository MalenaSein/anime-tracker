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
  streamingAPI: { set: jest.fn() }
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
jest.mock('../components/Statistics', () => () => null);
jest.mock('../components/ScheduleCalendar', () => () => null);
jest.mock('../components/MusicPlayer', () => () => null);
jest.mock('../components/MobileNav', () => () => null);
jest.mock('../components/SearchAnime', () => () => null);
jest.mock('../components/AnimeListsModal', () => () => null);
jest.mock('../components/DesktopSideAd', () => () => null);
jest.mock('../components/InlineAd', () => () => null);
jest.mock('./ProfilePage', () => () => null);
jest.mock('./SettingsPage', () => () => null);
jest.mock('./FriendsPage', () => () => null);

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

beforeEach(() => {
  animeAPI.getAll.mockResolvedValue([]);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.clearAllMocks();
});

test('Dashboard mobile mantiene la barra de categorías al entrar y salir de Novedades', async () => {
  mount(<Dashboard user={{ username: 'ana', email: 'ana@example.com' }} onLogout={jest.fn()} />);
  await flush();

  const tabsBefore = container.querySelector('.tabs');
  expect(tabsBefore).not.toBeNull();

  act(() => {
    findButton('Novedades').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  expect(container.querySelector('.tabs')).toBe(tabsBefore);
  expect(findButton('Novedades').classList.contains('nav-tab-active')).toBe(true);
  expect(container.querySelector('.mobile-list-heading')).toBeNull();

  act(() => {
    findButton('Viendo').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  expect(container.querySelector('.tabs')).toBe(tabsBefore);
  expect(container.querySelector('.mobile-list-heading')).not.toBeNull();
  expect(findButton('Novedades').classList.contains('nav-tab-active')).toBe(false);
});

test('Dashboard mobile mantiene la barra de categorías al seleccionar Estadísticas', async () => {
  mount(<Dashboard user={{ username: 'ana', email: 'ana@example.com' }} onLogout={jest.fn()} />);
  await flush();

  const tabsBefore = container.querySelector('.tabs');
  expect(tabsBefore).not.toBeNull();

  act(() => {
    findButton('Estadísticas').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  expect(container.querySelector('.tabs')).toBe(tabsBefore);
  expect(container.querySelector('.tabs').classList.contains('tabs-statistics')).toBe(true);
  expect(findButton('Estadísticas').classList.contains('nav-tab-active')).toBe(true);
  expect(container.querySelector('.mobile-list-heading')).toBeNull();

  act(() => {
    findButton('Viendo').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  expect(container.querySelector('.tabs')).toBe(tabsBefore);
  expect(container.querySelector('.tabs').classList.contains('tabs-statistics')).toBe(false);
  expect(container.querySelector('.mobile-list-heading')).not.toBeNull();
  expect(findButton('Estadísticas').classList.contains('nav-tab-active')).toBe(false);
});
