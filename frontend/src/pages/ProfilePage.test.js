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
      topGenre: 'Shonen',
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
  expect(container.textContent).toContain('Género más visto');
  expect(container.textContent).toContain('Shonen');
  expect(container.textContent).not.toContain('Racha actual');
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

test('ProfilePage: permite encuadrar la imagen antes de subir la foto de perfil', async () => {
  profileAPI.getMe.mockResolvedValue(baseData({
    profile: { avatar_url: 'https://cdn.example/avatar.png' }
  }));
  profileAPI.uploadAvatar.mockResolvedValue(baseData({
    profile: { avatar_url: '/uploads/avatars/1-abc.png' }
  }));

  const originalImage = window.Image;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  const originalGetContext = HTMLCanvasElement.prototype.getContext;
  const originalToDataURL = HTMLCanvasElement.prototype.toDataURL;

  window.Image = class {
    set src(value) {
      this._src = value;
      this.naturalWidth = 1200;
      this.naturalHeight = 800;
      this.width = 1200;
      this.height = 800;
      if (this.onload) setTimeout(() => this.onload(), 0);
    }
  };
  URL.createObjectURL = jest.fn(() => 'blob:preview');
  URL.revokeObjectURL = jest.fn();
  HTMLCanvasElement.prototype.getContext = jest.fn(() => ({
    fillStyle: '',
    fillRect: jest.fn(),
    drawImage: jest.fn()
  }));
  HTMLCanvasElement.prototype.toDataURL = jest.fn(() => 'data:image/jpeg;base64,CROPPED');

  try {
    mount(
      <ProfilePage
        user={{ username: 'ana', email: 'ana@example.com', avatarUrl: null }}
        onOpenSettings={jest.fn()}
        onLogout={jest.fn()}
        onProfileUpdated={jest.fn()}
      />
    );
    await flush();

    act(() => {
      container.querySelector('[aria-label="Editar foto de perfil"]')
        .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(container.querySelector('[role="dialog"][aria-label="Editar foto de perfil"]')).not.toBeNull();
    expect(container.querySelector('.profile-crop-stage')).toBeNull();

    const fileInput = container.querySelector('input[type="file"]');
    const file = new File(['fake-image'], 'avatar.png', { type: 'image/png' });
    Object.defineProperty(fileInput, 'files', { value: [file], configurable: true });
    await act(async () => {
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));
      await Promise.resolve();
    });
    await flush();

    expect(container.querySelector('.profile-crop-stage')).not.toBeNull();
    expect(container.querySelector('.profile-crop-stage-avatar')).not.toBeNull();
    expect(container.querySelector('.profile-crop-image')).not.toBeNull();

    const form = fileInput.closest('form');
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await Promise.resolve();
    });
    await flush();

    expect(profileAPI.uploadAvatar).toHaveBeenCalledWith('data:image/jpeg;base64,CROPPED');
    expect(container.querySelector('.profile-crop-stage')).toBeNull();
    expect(container.textContent).toContain('Foto de perfil actualizada');
  } finally {
    window.Image = originalImage;
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    HTMLCanvasElement.prototype.getContext = originalGetContext;
    HTMLCanvasElement.prototype.toDataURL = originalToDataURL;
  }
});

test('ProfilePage muestra el botón Volver en escritorio y llama a onBack', async () => {
  profileAPI.getMe.mockResolvedValue(baseData());
  const onBack = jest.fn();

  mount(
    <ProfilePage
      user={{ username: 'ana', email: 'ana@example.com', avatarUrl: null }}
      onOpenSettings={jest.fn()}
      onLogout={jest.fn()}
      onProfileUpdated={jest.fn()}
      onBack={onBack}
    />
  );
  await flush();

  const backButton = container.querySelector('[aria-label="Volver"]');
  expect(backButton).not.toBeNull();
  expect(backButton.classList.contains('hide-below-768')).toBe(true);

  act(() => {
    backButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  expect(onBack).toHaveBeenCalledTimes(1);
});

test('ProfilePage no muestra el botón Volver si no se pasa onBack', async () => {
  profileAPI.getMe.mockResolvedValue(baseData());

  mount(
    <ProfilePage
      user={{ username: 'ana', email: 'ana@example.com', avatarUrl: null }}
      onOpenSettings={jest.fn()}
      onLogout={jest.fn()}
      onProfileUpdated={jest.fn()}
    />
  );
  await flush();

  expect(container.querySelector('[aria-label="Volver"]')).toBeNull();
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

test('ProfilePage: mantiene marcado perfil público cuando la API devuelve 1', async () => {
  profileAPI.getMe.mockResolvedValue(baseData({ profile: { is_public: 1 } }));
  profileAPI.updateMe.mockResolvedValue(baseData({ profile: { is_public: true } }));
  const user = { username: 'ana', email: 'ana@example.com', avatarUrl: null };

  mount(
    <ProfilePage
      user={user}
      onOpenSettings={jest.fn()}
      onLogout={jest.fn()}
      onProfileUpdated={jest.fn()}
    />
  );
  await flush();

  act(() => {
    container.querySelector('[aria-label="Editar perfil"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await flush();

  const checkbox = container.querySelector('.profile-public-toggle input');
  expect(checkbox.checked).toBe(true);

  await act(async () => {
    checkbox.closest('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await Promise.resolve();
  });
  await flush();

  expect(profileAPI.updateMe).toHaveBeenCalledWith(expect.objectContaining({ is_public: true }));
});
