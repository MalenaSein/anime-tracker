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
jest.mock('../components/ImportAnimeModal', () => (props) => {
  if (!props.show) return null;
  const react = require('react');
  return react.createElement(
    'button',
    {
      'data-test-import': true,
      onClick: () => props.onImport([{ nombre: 'Naruto' }], { replace: false })
    },
    'Ejecutar importación'
  );
});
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

function renderDashboard() {
  mount(<Dashboard user={{ username: 'ana', email: 'ana@example.com' }} onLogout={jest.fn()} />);
}

beforeEach(() => {
  window.history.replaceState({}, '', '/');
  animeAPI.getAll.mockResolvedValue([]);
  animeAPI.importMany.mockResolvedValue({ imported: 1, updated: 0, deleted: 0, skipped: 0, failed: 0 });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.clearAllMocks();
});

test('la importación completa metadatos en segundo plano aunque llegue un 429', async () => {
  const rateLimitError = Object.assign(new Error('Demasiadas actualizaciones'), { status: 429 });
  animeAPI.refreshCovers.mockRejectedValueOnce(rateLimitError);
  const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});

  renderDashboard();
  await flush();

  act(() => {
    findButton('Importar lista').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await flush();

  act(() => {
    container.querySelector('[data-test-import]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await flush();
  await flush();

  expect(animeAPI.importMany).toHaveBeenCalledTimes(1);
  expect(animeAPI.refreshCovers).toHaveBeenCalledWith(10);
  expect(warnSpy).toHaveBeenCalledWith(
    expect.stringContaining('el servidor continuará en segundo plano')
  );
  warnSpy.mockRestore();
});

test('reanuda el refresco hasta terminar y recarga la lista al final', async () => {
  animeAPI.refreshCovers
    .mockResolvedValueOnce({ processed: 10, updated: 10, failed: 0, remaining: 5 })
    .mockResolvedValueOnce({ processed: 5, updated: 5, failed: 0, remaining: 0 });

  renderDashboard();
  await flush();

  act(() => {
    findButton('Importar lista').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await flush();

  act(() => {
    container.querySelector('[data-test-import]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await flush();
  await flush();

  expect(animeAPI.refreshCovers).toHaveBeenCalledTimes(2);
  expect(animeAPI.getAll).toHaveBeenCalledTimes(3);
});
