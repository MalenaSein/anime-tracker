import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ProfilePage from './ProfilePage';
import { animeAPI, authAPI, profileAPI } from '../services/api';

jest.mock('../services/api', () => ({
  profileAPI: {
    getMe: jest.fn(),
    updateMe: jest.fn(),
    uploadAvatar: jest.fn(),
    uploadBanner: jest.fn(),
    removeAvatar: jest.fn(),
    removeBanner: jest.fn()
  },
  animeAPI: {
    getAll: jest.fn()
  },
  authAPI: {
    changeUsername: jest.fn()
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

function baseData(overrides = {}) {
  return {
    profile: {
      user_id: 1,
      bio: null,
      avatar_url: null,
      banner_url: null,
      accent_color: '#8e3a4b',
      favorite_anime_id: null,
      favorite_anime_nombre: null,
      is_public: false,
      ...(overrides.profile || {})
    },
    progress: {
      totalXp: 120,
      level: 2,
      xpIntoLevel: 20,
      xpForNextLevel: 100,
      episodesWatched: 42,
      animesCompleted: 3,
      currentStreak: 2,
      longestStreak: 5,
      ...(overrides.progress || {})
    },
    achievements: overrides.achievements || [
      {
        code: 'first_completed',
        nombre: 'Primer final',
        descripcion: 'Completaste tu primer anime',
        xp_reward: 50,
        unlocked: true
      },
      {
        code: 'streak_30',
        nombre: 'Racha de 30',
        descripcion: 'Mantené una racha de 30 días',
        xp_reward: 100,
        unlocked: false
      }
    ]
  };
}

beforeEach(() => {
  animeAPI.getAll.mockResolvedValue([]);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  localStorage.clear();
  jest.clearAllMocks();
});

test('ProfilePage muestra usuario, bio vacía, estadísticas y logros con placeholders', async () => {
  profileAPI.getMe.mockResolvedValue(baseData());
  const onOpenSettings = jest.fn();
  const onLogout = jest.fn();

  mount(
    <ProfilePage
      user={{ username: 'ana', email: 'ana@example.com', avatarUrl: null }}
      onOpenSettings={onOpenSettings}
      onLogout={onLogout}
      onProfileUpdated={jest.fn()}
    />
  );
  await flush();

  expect(profileAPI.getMe).toHaveBeenCalled();
  expect(container.textContent).toContain('@ana');
  expect(container.textContent).toContain('Sin biografía');
  expect(container.textContent).toContain('Poder');
  expect(container.textContent).toContain('120 XP');
  expect(container.textContent).toContain('Episodios');
  expect(container.textContent).toContain('42');
  expect(container.textContent).toContain('Racha actual');
  expect(container.textContent).toContain('Primer final');
  expect(container.textContent).toContain('Racha de 30');

  expect(container.querySelector('.profile-avatar img')).toBeNull();
  expect(container.querySelector('.profile-avatar-placeholder')).not.toBeNull();
  expect(container.querySelector('.profile-cover img')).toBeNull();
  expect(container.querySelector('.profile-cover-placeholder')).not.toBeNull();

  act(() => {
    container.querySelector('[aria-label="Configuración"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  expect(onOpenSettings).toHaveBeenCalledTimes(1);

  act(() => {
    container.querySelector('[aria-label="Cerrar sesión"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  expect(onLogout).toHaveBeenCalledTimes(1);
});

test('ProfilePage muestra avatar y banner y permite editarlos al tocarlos', async () => {
  const initial = baseData({
    profile: {
      bio: 'Fan del anime',
      avatar_url: 'https://cdn.example/avatar.png',
      banner_url: 'https://cdn.example/banner.jpg'
    }
  });
  profileAPI.getMe.mockResolvedValue(initial);
  profileAPI.updateMe.mockResolvedValue(baseData({
    profile: {
      bio: 'Fan del anime',
      avatar_url: 'https://cdn.example/nuevo.png',
      banner_url: 'https://cdn.example/banner.jpg'
    }
  }));
  profileAPI.removeBanner.mockResolvedValue(baseData({
    profile: {
      bio: 'Fan del anime',
      avatar_url: 'https://cdn.example/nuevo.png',
      banner_url: null
    }
  }));
  const onProfileUpdated = jest.fn();
  const user = { username: 'ana', email: 'ana@example.com', avatarUrl: 'https://cdn.example/avatar.png' };

  mount(
    <ProfilePage
      user={user}
      onOpenSettings={jest.fn()}
      onLogout={jest.fn()}
      onProfileUpdated={onProfileUpdated}
    />
  );
  await flush();

  expect(container.querySelector('.profile-avatar img').getAttribute('src')).toBe('https://cdn.example/avatar.png');
  expect(container.querySelector('.profile-cover img').getAttribute('src')).toBe('https://cdn.example/banner.jpg');

  act(() => {
    container.querySelector('[aria-label="Editar foto de perfil"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  expect(container.querySelector('[role="dialog"][aria-label="Editar foto de perfil"]')).not.toBeNull();

  const urlInput = container.querySelector('#profile-image-url-avatar');
  const valueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  await act(async () => {
    valueSetter.call(urlInput, 'https://cdn.example/nuevo.png');
    urlInput.dispatchEvent(new Event('input', { bubbles: true }));
    await Promise.resolve();
  });
  const avatarForm = urlInput.closest('form');
  await act(async () => {
    avatarForm.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await Promise.resolve();
  });
  await flush();

  expect(profileAPI.updateMe).toHaveBeenCalledWith({ avatar_url: 'https://cdn.example/nuevo.png' });
  expect(container.querySelector('.profile-avatar img').getAttribute('src')).toBe('https://cdn.example/nuevo.png');
  expect(container.querySelector('[role="dialog"][aria-label="Editar foto de perfil"]')).toBeNull();
  expect(onProfileUpdated).toHaveBeenCalledWith(expect.objectContaining({
    avatarUrl: 'https://cdn.example/nuevo.png'
  }));
  expect(container.textContent).toContain('Foto de perfil actualizada');

  act(() => {
    container.querySelector('[aria-label="Editar banner"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  expect(container.querySelector('[role="dialog"][aria-label="Editar banner"]')).not.toBeNull();

  const removeButton = Array.from(container.querySelectorAll('button'))
    .find((button) => button.textContent.includes('Quitar'));
  await act(async () => {
    removeButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(profileAPI.removeBanner).toHaveBeenCalled();
  expect(container.querySelector('.profile-cover img')).toBeNull();
  expect(container.querySelector('.profile-cover-placeholder')).not.toBeNull();
  expect(container.textContent).toContain('Banner actualizado');
});

test('ProfilePage: el lápiz abre la edición y guarda la biografía', async () => {
  profileAPI.getMe.mockResolvedValue(baseData());
  profileAPI.updateMe.mockResolvedValue(baseData({
    profile: { bio: 'Nueva bio', accent_color: '#123456' }
  }));
  const onProfileUpdated = jest.fn();
  const user = { username: 'ana', email: 'ana@example.com', avatarUrl: null };

  mount(
    <ProfilePage
      user={user}
      onOpenSettings={jest.fn()}
      onLogout={jest.fn()}
      onProfileUpdated={onProfileUpdated}
    />
  );
  await flush();

  act(() => {
    container.querySelector('[aria-label="Editar perfil"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await flush();

  const dialog = container.querySelector('[role="dialog"][aria-label="Editar perfil"]');
  expect(dialog).not.toBeNull();
  expect(dialog.textContent).toContain('Agregar foto');
  expect(dialog.textContent).toContain('Agregar banner');

  const bioInput = container.querySelector('#profile-edit-bio');
  const valueSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
  await act(async () => {
    valueSetter.call(bioInput, 'Nueva bio');
    bioInput.dispatchEvent(new Event('input', { bubbles: true }));
    await Promise.resolve();
  });

  const form = bioInput.closest('form');
  await act(async () => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await Promise.resolve();
  });
  await flush();

  expect(profileAPI.updateMe).toHaveBeenCalledWith({
    bio: 'Nueva bio',
    accent_color: '#8e3a4b',
    favorite_anime_id: null,
    is_public: false
  });
  expect(container.querySelector('[role="dialog"][aria-label="Editar perfil"]')).toBeNull();
  expect(container.textContent).toContain('Nueva bio');
  expect(container.textContent).toContain('Perfil actualizado');
  expect(authAPI.changeUsername).not.toHaveBeenCalled();
  expect(onProfileUpdated).toHaveBeenCalledWith(expect.objectContaining({
    username: 'ana',
    avatarUrl: null
  }));
});
