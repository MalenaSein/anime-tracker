import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import DirectChatModal from './DirectChatModal';
import WatchPartyModal from './WatchPartyModal';
import { socialAPI } from '../services/api';

jest.mock('../services/api', () => ({
  socialAPI: {
    getDirectMessages: jest.fn(),
    sendDirectMessage: jest.fn(),
    getWatchParty: jest.fn(),
    getWatchPartyMessages: jest.fn(),
    updateWatchParty: jest.fn(),
    createWatchParty: jest.fn(),
    leaveWatchParty: jest.fn(),
    sendWatchPartyMessage: jest.fn()
  },
  animeAPI: {
    getAll: jest.fn()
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
  act(() => root.unmount());
  container.remove();
  jest.clearAllMocks();
});

test('DirectChatModal carga la conversación y envía un mensaje', async () => {
  socialAPI.getDirectMessages.mockResolvedValue({
    messages: [
      { id: 1, content: 'Hola', mine: false, created_at: '2026-12-25 10:00:00' },
      { id: 2, content: 'Qué haces', mine: true, created_at: '2026-12-25 10:01:00' }
    ],
    hasMore: false
  });
  socialAPI.sendDirectMessage.mockResolvedValue({
    id: 3, content: 'Todo bien', mine: true, created_at: '2026-12-25 10:02:00'
  });

  mount(<DirectChatModal friend={{ user_id: 2, username: 'beto' }} onClose={jest.fn()} />);
  await flush();

  expect(socialAPI.getDirectMessages).toHaveBeenCalledWith(2, { limit: 50 });
  expect(container.textContent).toContain('Hola');
  expect(container.textContent).toContain('Qué haces');

  const input = container.querySelector('input[aria-label="Mensaje"]');
  const valueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  await act(async () => {
    valueSetter.call(input, 'Todo bien');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await Promise.resolve();
  });
  await act(async () => {
    input.closest('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await Promise.resolve();
  });
  await flush();

  expect(socialAPI.sendDirectMessage).toHaveBeenCalledWith(2, 'Todo bien');
  expect(container.textContent).toContain('Todo bien');
});

test('WatchPartyModal muestra la sala y permite avanzar el episodio', async () => {
  const party = {
    id: 3,
    host_id: 1,
    guest_id: 2,
    anime_id: 5,
    anime: { id: 5, nombre: 'Naruto', imagen_url: null },
    episode: 1,
    position: 0,
    status: 'active',
    is_host: true,
    participants: [
      { id: 1, username: 'ana', avatar_url: null, role: 'host' },
      { id: 2, username: 'beto', avatar_url: null, role: 'guest' }
    ]
  };
  socialAPI.getWatchParty.mockResolvedValue(party);
  socialAPI.getWatchPartyMessages.mockResolvedValue({ messages: [] });
  socialAPI.updateWatchParty.mockResolvedValue({ ...party, episode: 2 });

  mount(<WatchPartyModal partyId={3} onClose={jest.fn()} />);
  await flush();
  await flush();

  expect(container.textContent).toContain('Naruto');
  expect(container.textContent).toContain('ana');
  expect(container.textContent).toContain('beto');

  const nextButton = container.querySelector('button[aria-label="Episodio siguiente"]');
  await act(async () => {
    nextButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(socialAPI.updateWatchParty).toHaveBeenCalledWith(3, { episode: 2 });
});

test('DirectChatModal enfoca el campo de mensaje al abrir en escritorio', async () => {
  socialAPI.getDirectMessages.mockResolvedValue({ messages: [], hasMore: false });
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1024 });

  mount(<DirectChatModal friend={{ user_id: 2, username: 'beto' }} onClose={jest.fn()} />);
  await flush();

  const input = container.querySelector('input[aria-label="Mensaje"]');
  expect(document.activeElement).toBe(input);
});

test('DirectChatModal no enfoca el campo de mensaje en móvil', async () => {
  socialAPI.getDirectMessages.mockResolvedValue({ messages: [], hasMore: false });
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 375 });

  mount(<DirectChatModal friend={{ user_id: 2, username: 'beto' }} onClose={jest.fn()} />);
  await flush();

  const input = container.querySelector('input[aria-label="Mensaje"]');
  expect(document.activeElement).not.toBe(input);
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1024 });
});
