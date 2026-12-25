import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import AnimeDetailsModal from './AnimeDetailsModal';
import ProfileModal from './ProfileModal';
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

test('ProfileModal muestra progreso, logros y privacidad del perfil', async () => {
  mount(
    <ProfileModal
      show
      user={{ username: 'ana', hasPassword: true }}
      onClose={jest.fn()}
    />
  );

  expect(container.textContent).toContain('Perfil y progreso');

  const profileButton = Array.from(container.querySelectorAll('button'))
    .find((button) => button.textContent.includes('Perfil y progreso'));
  act(() => {
    profileButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await flush();

  expect(profileAPI.getMe).toHaveBeenCalled();
  expect(container.textContent).toContain('Nivel 2');
  expect(container.textContent).toContain('Primer final');
  expect(container.textContent).toContain('Perfil público');
  expect(container.textContent).toContain('Fan del anime');
});


test('ProfileModal carga y guarda las preferencias de notificaciones', async () => {
  mount(
    <ProfileModal
      show
      user={{ username: 'ana', hasPassword: true }}
      onClose={jest.fn()}
    />
  );

  const notificationsButton = Array.from(container.querySelectorAll('button'))
    .find((button) => button.textContent.includes('Notificaciones'));
  act(() => {
    notificationsButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await flush();

  expect(notificationAPI.getSettings).toHaveBeenCalled();
  expect(container.textContent).toContain('Calendario y episodios');
  expect(container.textContent).toContain('Solicitudes de amistad');
  expect(container.textContent).toContain('Publicaciones de clubes');
  expect(container.textContent).toContain('Chat grupal');

  const checkboxes = container.querySelectorAll('.notif-setting-row input');
  expect(checkboxes.length).toBe(6);

  act(() => {
    checkboxes[0].click();
    checkboxes[3].click();
  });

  const form = container.querySelector('.notif-settings-list').closest('form');
  await act(async () => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await Promise.resolve();
  });
  await flush();

  expect(notificationAPI.updateSettings).toHaveBeenCalledWith({
    calendar_enabled: false,
    friend_requests_enabled: true,
    club_posts_enabled: true,
    club_chat_enabled: false,
    direct_messages_enabled: true,
    watch_parties_enabled: true
  });
  expect(container.textContent).toContain('Preferencias de notificaciones guardadas');
});
