import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import SettingsPage from './SettingsPage';
import { authAPI, notificationAPI } from '../services/api';

const mockSetTheme = jest.fn();

jest.mock('../hooks/useTheme', () => ({
  useTheme: () => ({ theme: 'light', setTheme: mockSetTheme, toggleTheme: jest.fn() })
}));

jest.mock('../components/NotificationButton', () => () => <div data-testid="notification-button" />);

jest.mock('../components/PremiumModal', () => ({ onClose }) => (
  <div data-testid="premium-modal">
    Planes disponibles
    <button type="button" onClick={onClose}>Volver de planes</button>
  </div>
));

jest.mock('../services/api', () => ({
  authAPI: {
    deleteAccount: jest.fn()
  },
  notificationAPI: {
    getSettings: jest.fn(),
    updateSettings: jest.fn()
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

function findButton(text) {
  return Array.from(container.querySelectorAll('button'))
    .find((button) => button.textContent.includes(text));
}

beforeEach(() => {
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
      club_chat_enabled: false,
      direct_messages_enabled: true,
      watch_parties_enabled: true
    }
  });
  authAPI.deleteAccount.mockResolvedValue({ message: 'ok' });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.clearAllMocks();
});

test('SettingsPage muestra notificaciones, apariencia, planes y eliminar cuenta', () => {
  const onClose = jest.fn();
  mount(<SettingsPage show user={{ username: 'ana', hasPassword: true }} onClose={onClose} onAccountDeleted={jest.fn()} />);

  expect(container.textContent).toContain('Configuración');
  expect(container.textContent).toContain('Notificaciones');
  expect(container.textContent).toContain('Apariencia');
  expect(container.textContent).toContain('Planes');
  expect(container.textContent).toContain('Eliminar cuenta');
  expect(container.textContent).not.toContain('Perfil y progreso');
  expect(container.textContent).not.toContain('Cambiar nombre de usuario');

  act(() => {
    container.querySelector('[aria-label="Cerrar configuración"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('SettingsPage carga y guarda las preferencias de notificaciones', async () => {
  mount(<SettingsPage show user={{ username: 'ana', hasPassword: true }} onClose={jest.fn()} onAccountDeleted={jest.fn()} />);

  act(() => {
    findButton('Notificaciones').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await flush();

  expect(notificationAPI.getSettings).toHaveBeenCalled();
  expect(container.textContent).toContain('Calendario y episodios');
  expect(container.textContent).toContain('Solicitudes de amistad');
  expect(container.textContent).toContain('Publicaciones de clubes');
  expect(container.textContent).toContain('Chat grupal');
  expect(container.textContent).toContain('Invitaciones a clubes');
  expect(container.querySelector('[data-testid="notification-button"]')).not.toBeNull();

  const checkboxes = container.querySelectorAll('.notif-setting-row input');
  expect(checkboxes.length).toBe(7);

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
    club_invites_enabled: true,
    direct_messages_enabled: true,
    watch_parties_enabled: true
  });
  expect(container.textContent).toContain('Preferencias de notificaciones guardadas');
});

test('SettingsPage permite cambiar el tema desde Apariencia', () => {
  mount(<SettingsPage show user={{ username: 'ana' }} onClose={jest.fn()} onAccountDeleted={jest.fn()} />);

  act(() => {
    findButton('Apariencia').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  expect(container.textContent).toContain('Elegí cómo se ve la app en este dispositivo.');
  const darkButton = findButton('Oscuro');
  act(() => {
    darkButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  expect(mockSetTheme).toHaveBeenCalledWith('dark');
});

test('SettingsPage abre Planes y vuelve al menú', () => {
  mount(<SettingsPage show user={{ username: 'ana' }} onClose={jest.fn()} onAccountDeleted={jest.fn()} />);

  act(() => {
    findButton('Planes').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  expect(container.querySelector('[data-testid="premium-modal"]')).not.toBeNull();

  act(() => {
    findButton('Volver de planes').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  expect(container.querySelector('[data-testid="premium-modal"]')).toBeNull();
  expect(container.textContent).toContain('Eliminar cuenta');
});

test('SettingsPage elimina la cuenta con la contraseña ingresada', async () => {
  const onAccountDeleted = jest.fn();
  mount(<SettingsPage show user={{ username: 'ana', hasPassword: true }} onClose={jest.fn()} onAccountDeleted={onAccountDeleted} />);

  act(() => {
    findButton('Eliminar cuenta').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  const input = container.querySelector('#settings-delete-password');
  expect(input).not.toBeNull();
  const valueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  await act(async () => {
    valueSetter.call(input, 'secreto');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await Promise.resolve();
  });

  const form = input.closest('form');
  await act(async () => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await Promise.resolve();
  });
  await flush();

  expect(authAPI.deleteAccount).toHaveBeenCalledWith('secreto');
  expect(onAccountDeleted).toHaveBeenCalledTimes(1);
});
