import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import AnimeDetailsModal from './AnimeDetailsModal';
import { ratingAPI, streamingAPI, profileAPI, animeAPI, notificationAPI } from '../services/api';

jest.mock('../hooks/useTheme', () => ({
  useTheme: () => ({ theme: 'light', setTheme: jest.fn(), toggleTheme: jest.fn() })
}));

jest.mock('../services/api', () => ({
  authAPI: {
    changeUsername: jest.fn(),
    deleteAccount: jest.fn()
  },
  ratingAPI: {
    getAll: jest.fn(),
    set: jest.fn(),
    remove: jest.fn()
  },
  streamingAPI: {
    getServices: jest.fn(),
    get: jest.fn(),
    set: jest.fn(),
    remove: jest.fn()
  },
  profileAPI: {
    getMe: jest.fn(),
    updateMe: jest.fn(),
    getPublic: jest.fn()
  },
  animeAPI: {
    getAll: jest.fn()
  },
  notificationAPI: {
    getAll: jest.fn(),
    getSettings: jest.fn(),
    updateSettings: jest.fn(),
    markRead: jest.fn(),
    markAllRead: jest.fn()
  }
}));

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

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  jest.clearAllMocks();
});

beforeEach(() => {
  streamingAPI.getServices.mockResolvedValue([
    { id: 1, nombre: 'Netflix' },
    { id: 2, nombre: 'Crunchyroll' }
  ]);
  streamingAPI.get.mockResolvedValue(null);
  streamingAPI.set.mockResolvedValue({
    service_id: 1,
    url: 'https://www.netflix.com/title/1',
    service_nombre: 'Netflix'
  });
  streamingAPI.remove.mockResolvedValue({ message: 'ok' });
  ratingAPI.getAll.mockResolvedValue({ ratings: [] });
  ratingAPI.set.mockResolvedValue({
    ratings: [{ temporada: 1, calificacion: 5, episodes: [] }]
  });
  ratingAPI.remove.mockResolvedValue({ ratings: [] });

  profileAPI.getMe.mockResolvedValue({
    profile: {
      user_id: 1,
      bio: 'Fan del anime',
      avatar_url: null,
      accent_color: '#8e3a4b',
      favorite_anime_id: null,
      favorite_anime_nombre: null,
      is_public: false
    },
    progress: { totalXp: 120, level: 2, xpIntoLevel: 20, xpForNextLevel: 100 },
    achievements: [{
      code: 'first_completed',
      nombre: 'Primer final',
      descripcion: 'Completaste tu primer anime',
      xp_reward: 50,
      unlocked: true,
      unlocked_at: '2026-01-01'
    }]
  });
  animeAPI.getAll.mockResolvedValue([]);
  notificationAPI.getSettings.mockResolvedValue({
    settings: {
      calendar_enabled: true,
      friend_requests_enabled: true,
      club_posts_enabled: true,
      club_chat_enabled: true
    }
  });
  notificationAPI.updateSettings.mockResolvedValue({
    settings: {
      calendar_enabled: false,
      friend_requests_enabled: true,
      club_posts_enabled: true,
      club_chat_enabled: false
    }
  });
});

test('AnimeDetailsModal muestra streaming y guarda una calificación de temporada', async () => {
  mount(<AnimeDetailsModal anime={{ id: 7, nombre: 'Naruto', estado: 'viendo', tipo: 'TV', capitulos_vistos: 12, calificacion: 4 }} onClose={jest.fn()} />);
  await flush();

  expect(container.textContent).toContain('Naruto');
  expect(container.querySelector('[aria-label="Ficha del anime"]')).not.toBeNull();
  expect(container.textContent).toContain('Viendo');
  expect(container.textContent).toContain('Capítulos vistos');
  expect(container.textContent).toContain('¿Dónde lo estás viendo?');
  expect(container.textContent).toContain('Tus calificaciones');

  const seasonGroup = container.querySelector('[aria-label="Calificación de temporada"]');
  const stars = seasonGroup.querySelectorAll('button');
  act(() => {
    stars[4].dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  const seasonSection = Array.from(container.querySelectorAll('section'))
    .find((section) => section.textContent.includes('Calificación por temporada'));
  const saveButton = Array.from(seasonSection.querySelectorAll('button'))
    .find((button) => button.textContent.includes('Guardar'));

  await act(async () => {
    saveButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(ratingAPI.set).toHaveBeenCalledWith(7, {
    temporada: 1,
    episodio: 0,
    calificacion: 5
  });
  expect(container.textContent).toContain('Temporada 1');
});

test('AnimeDetailsModal guarda streaming solo con el servicio y abre la home del servicio', async () => {
  streamingAPI.set.mockResolvedValue({
    service_id: 2,
    url: '',
    url_home: 'https://www.crunchyroll.com',
    service_nombre: 'Crunchyroll'
  });

  mount(<AnimeDetailsModal anime={{ id: 7, nombre: 'Naruto' }} onClose={jest.fn()} />);
  await flush();

  const select = container.querySelector('[aria-label="Servicio de streaming"]');
  const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
  act(() => {
    setter.call(select, '2');
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });

  const streamingSection = Array.from(container.querySelectorAll('section'))
    .find((section) => section.textContent.includes('¿Dónde lo estás viendo?'));
  const saveButton = Array.from(streamingSection.querySelectorAll('button'))
    .find((button) => button.textContent.includes('Guardar'));

  await act(async () => {
    saveButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(streamingAPI.set).toHaveBeenCalledWith(7, { service_id: 2, url: '' });
  const openLink = Array.from(container.querySelectorAll('a'))
    .find((link) => link.getAttribute('href') === 'https://www.crunchyroll.com');
  expect(openLink).toBeTruthy();
});

test('AnimeDetailsModal valida que falte elegir servicio de streaming', async () => {
  mount(<AnimeDetailsModal anime={{ id: 7, nombre: 'Naruto' }} onClose={jest.fn()} />);
  await flush();

  const streamingSection = Array.from(container.querySelectorAll('section'))
    .find((section) => section.textContent.includes('¿Dónde lo estás viendo?'));
  const saveButton = Array.from(streamingSection.querySelectorAll('button'))
    .find((button) => button.textContent.includes('Guardar'));

  act(() => {
    saveButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  expect(container.textContent).toContain('Elegí un servicio de streaming');
  expect(streamingAPI.set).not.toHaveBeenCalled();
});
