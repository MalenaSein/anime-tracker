import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import NotificationBell from './NotificationBell';
import { notificationAPI } from '../services/api';

jest.mock('../services/api', () => ({
  notificationAPI: {
    getAll: jest.fn(),
    markRead: jest.fn(),
    markAllRead: jest.fn()
  }
}));

global.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

beforeEach(() => {
  notificationAPI.getAll.mockResolvedValue({
    notifications: [{
      id: 1,
      type: 'friend_request',
      title: 'Nueva solicitud de amistad',
      body: 'beto te envió una solicitud de amistad',
      created_at: new Date().toISOString(),
      read: false
    }],
    unreadCount: 1
  });
  notificationAPI.markRead.mockResolvedValue({ ok: true });
  notificationAPI.markAllRead.mockResolvedValue({ ok: true });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.clearAllMocks();
  jest.restoreAllMocks();
});

test('NotificationBell muestra no leídas y al abrirlas lleva a amigos', async () => {
  const onOpenSocial = jest.fn();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);

  act(() => {
    root.render(<NotificationBell onOpenSocial={onOpenSocial} />);
  });
  await flush();

  expect(container.textContent).toContain('1');

  const bell = container.querySelector('button[aria-label^="Notificaciones"]');
  act(() => {
    bell.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await flush();

  expect(container.textContent).toContain('Nueva solicitud de amistad');
  expect(container.textContent).toContain('beto te envió una solicitud de amistad');

  const item = Array.from(container.querySelectorAll('button'))
    .find((button) => button.textContent.includes('Nueva solicitud de amistad'));
  await act(async () => {
    item.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(notificationAPI.markRead).toHaveBeenCalledWith(1);
  expect(onOpenSocial).toHaveBeenCalledWith('friends');
});

test('NotificationBell mantiene el estado leído aunque el polling lo revierta', async () => {
  notificationAPI.getAll.mockResolvedValue({
    notifications: [{
      id: 9,
      type: 'friend_request',
      title: 'Nueva solicitud',
      body: 'beto te envió una solicitud',
      created_at: new Date().toISOString(),
      read: false
    }],
    unreadCount: 1
  });
  // El marcado queda en vuelo: el servidor todavía lo reporta como no leído.
  notificationAPI.markRead.mockImplementation(() => new Promise(() => {}));

  const onOpenSocial = jest.fn();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);

  act(() => {
    root.render(<NotificationBell onOpenSocial={onOpenSocial} />);
  });
  await flush();

  expect(container.querySelector('.notif-badge')).not.toBeNull();

  const bell = container.querySelector('button[aria-label^="Notificaciones"]');
  act(() => {
    bell.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await flush();

  const item = Array.from(container.querySelectorAll('button'))
    .find((button) => button.textContent.includes('Nueva solicitud'));
  await act(async () => {
    item.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(container.querySelector('.notif-badge')).toBeNull();

  // Simula el polling de fondo (focus) con el servidor aún devolviendo read: false.
  await act(async () => {
    window.dispatchEvent(new Event('focus'));
    await Promise.resolve();
  });
  await flush();

  expect(container.querySelector('.notif-badge')).toBeNull();
});

test('NotificationBell carga más notificaciones con el cursor', async () => {
  notificationAPI.getAll.mockImplementation(async (options = {}) => {
    if (options.before) {
      return {
        notifications: [{
          id: 1,
          type: 'friend_request',
          title: 'Notificación vieja',
          body: 'contenido viejo',
          created_at: new Date().toISOString(),
          read: true
        }],
        unreadCount: 0,
        nextCursor: null
      };
    }
    return {
      notifications: [{
        id: 2,
        type: 'friend_request',
        title: 'Notificación nueva',
        body: 'contenido nuevo',
        created_at: new Date().toISOString(),
        read: false
      }],
      unreadCount: 1,
      nextCursor: 2
    };
  });

  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root.render(<NotificationBell onOpenSocial={jest.fn()} />);
  });
  await flush();

  const bell = container.querySelector('button[aria-label^="Notificaciones"]');
  act(() => {
    bell.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await flush();

  expect(container.textContent).toContain('Notificación nueva');

  const moreButton = Array.from(container.querySelectorAll('button'))
    .find((button) => button.textContent.includes('Cargar más'));
  expect(moreButton).toBeTruthy();

  await act(async () => {
    moreButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(notificationAPI.getAll).toHaveBeenCalledWith({ before: 2, limit: 30 });
  expect(container.textContent).toContain('Notificación vieja');
});

test('NotificationBell abre el link de streaming en notificaciones de calendario', async () => {
  notificationAPI.getAll.mockResolvedValue({
    notifications: [{
      id: 7,
      type: 'calendar',
      title: 'Nuevo episodio',
      body: 'One Piece - 10:00',
      link: 'https://www.crunchyroll.com/one-piece',
      created_at: new Date().toISOString(),
      read: false
    }],
    unreadCount: 1
  });

  const openSpy = jest.spyOn(window, 'open').mockImplementation(() => null);
  const onOpenCalendar = jest.fn();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);

  act(() => {
    root.render(<NotificationBell onOpenCalendar={onOpenCalendar} />);
  });
  await flush();

  const bell = container.querySelector('button[aria-label^="Notificaciones"]');
  act(() => {
    bell.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await flush();

  const item = Array.from(container.querySelectorAll('button'))
    .find((button) => button.textContent.includes('One Piece - 10:00'));
  await act(async () => {
    item.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(notificationAPI.markRead).toHaveBeenCalledWith(7);
  expect(openSpy).toHaveBeenCalledWith(
    'https://www.crunchyroll.com/one-piece',
    '_blank',
    'noopener,noreferrer'
  );
  expect(onOpenCalendar).not.toHaveBeenCalled();
});

test('NotificationBell abre el calendario si la notificación no tiene link externo', async () => {
  notificationAPI.getAll.mockResolvedValue({
    notifications: [{
      id: 8,
      type: 'calendar',
      title: 'Nuevo episodio',
      body: 'One Piece - 10:00',
      link: '?view=calendar',
      created_at: new Date().toISOString(),
      read: false
    }],
    unreadCount: 1
  });

  const openSpy = jest.spyOn(window, 'open').mockImplementation(() => null);
  const onOpenCalendar = jest.fn();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);

  act(() => {
    root.render(<NotificationBell onOpenCalendar={onOpenCalendar} />);
  });
  await flush();

  const bell = container.querySelector('button[aria-label^="Notificaciones"]');
  act(() => {
    bell.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await flush();

  const item = Array.from(container.querySelectorAll('button'))
    .find((button) => button.textContent.includes('One Piece - 10:00'));
  await act(async () => {
    item.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(onOpenCalendar).toHaveBeenCalled();
  expect(openSpy).not.toHaveBeenCalled();
});

test('NotificationBell abre la conversación privada del remitente', async () => {
  notificationAPI.getAll.mockResolvedValue({
    notifications: [{
      id: 5,
      type: 'direct_message',
      actor_id: 42,
      actor_username: 'ana',
      title: 'Mensaje de ana',
      body: 'hola, ¿viste el capítulo?',
      created_at: new Date().toISOString(),
      read: false,
      count: 2
    }],
    unreadCount: 1
  });

  const onOpenChat = jest.fn();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);

  act(() => {
    root.render(<NotificationBell onOpenSocial={jest.fn()} onOpenChat={onOpenChat} />);
  });
  await flush();

  const bell = container.querySelector('button[aria-label^="Notificaciones"]');
  act(() => {
    bell.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await flush();

  expect(container.textContent).toContain('ana');
  expect(container.textContent).toContain('hola, ¿viste el capítulo?');

  const item = Array.from(container.querySelectorAll('button'))
    .find((button) => button.textContent.includes('hola, ¿viste el capítulo?'));
  await act(async () => {
    item.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(onOpenChat).toHaveBeenCalledWith(42);
});
