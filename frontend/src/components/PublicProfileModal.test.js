import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import PublicProfileModal from './PublicProfileModal';
import { profileAPI } from '../services/api';

jest.mock('../services/api', () => ({
  profileAPI: {
    getPublic: jest.fn()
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

beforeEach(() => {
  profileAPI.getPublic.mockResolvedValue({
    profile: {
      user_id: 2,
      username: 'beto',
      bio: 'Fan del shonen',
      avatar_url: null,
      banner_url: 'https://cdn.example/banner.jpg',
      accent_color: '#123456',
      favorite_anime_nombre: 'Naruto'
    },
    progress: {
      totalXp: 240,
      level: 3,
      xpIntoLevel: 40,
      xpForNextLevel: 100,
      episodesWatched: 120,
      animesCompleted: 4,
      topGenre: 'Acción',
      currentStreak: 2,
      longestStreak: 7
    },
    achievements: [{
      code: 'first_completed',
      nombre: 'Primer final',
      descripcion: 'Completaste tu primer anime',
      xp_reward: 50
    }]
  });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.clearAllMocks();
});

test('PublicProfileModal muestra el perfil público y sus estadísticas', async () => {
  mount(<PublicProfileModal username="beto" onClose={jest.fn()} />);
  await flush();

  expect(profileAPI.getPublic).toHaveBeenCalledWith('beto');
  expect(container.textContent).toContain('@beto');
  expect(container.textContent).toContain('Fan del shonen');
  expect(container.textContent).toContain('Nivel 3');
  expect(container.textContent).toContain('Primer final');
  expect(container.textContent).toContain('Episodios: 120');
  expect(container.textContent).toContain('Género más visto: Acción');
  expect(container.textContent).not.toContain('Racha actual');
  const banner = container.querySelector('img[alt="Banner de beto"]');
  expect(banner).not.toBeNull();
  expect(banner.getAttribute('src')).toBe('https://cdn.example/banner.jpg');
});

test('PublicProfileModal muestra un error si el perfil no es público', async () => {
  profileAPI.getPublic.mockRejectedValue(new Error('Perfil no encontrado'));
  mount(<PublicProfileModal username="nadie" onClose={jest.fn()} />);
  await flush();

  expect(container.textContent).toContain('Perfil no encontrado');
});

test('PublicProfileModal avisa cuando el perfil es privado', async () => {
  const privateError = new Error('Este perfil es privado');
  privateError.code = 'PROFILE_PRIVATE';
  profileAPI.getPublic.mockRejectedValue(privateError);
  mount(<PublicProfileModal username="privado" onClose={jest.fn()} />);
  await flush();

  expect(container.textContent).toContain('Este perfil es privado');
  expect(container.querySelector('.public-profile-private')).not.toBeNull();
});

test('PublicProfileModal muestra la portada predeterminada si el usuario no tiene banner', async () => {
  profileAPI.getPublic.mockResolvedValue({
    profile: {
      user_id: 2,
      username: 'beto',
      bio: 'Fan del shonen',
      avatar_url: null,
      banner_url: null,
      accent_color: '#123456',
      favorite_anime_nombre: 'Naruto'
    },
    progress: {},
    achievements: [],
    reviews: []
  });
  mount(<PublicProfileModal username="beto" onClose={jest.fn()} />);
  await flush();

  expect(container.querySelector('img[alt="Banner de beto"]')).toBeNull();
  const placeholder = container.querySelector('.public-profile-cover-placeholder');
  expect(placeholder).not.toBeNull();
  expect(placeholder.getAttribute('aria-label')).toBe('Portada predeterminada');
});
