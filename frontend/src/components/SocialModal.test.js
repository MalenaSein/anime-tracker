import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import SocialModal from './SocialModal';
import { socialAPI } from '../services/api';

jest.mock('../services/api', () => ({
  socialAPI: {
    getFriends: jest.fn(),
    searchUsers: jest.fn(),
    sendFriendRequest: jest.fn(),
    respondFriendRequest: jest.fn(),
    removeFriend: jest.fn(),
    getDirectThreads: jest.fn(),
    getWatchParties: jest.fn()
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

function mount(element) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root.render(element);
  });
}

function findButton(text) {
  return Array.from(container.querySelectorAll('button'))
    .find((button) => button.textContent.includes(text));
}

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.clearAllMocks();
});

beforeEach(() => {
  socialAPI.getFriends.mockResolvedValue({
    friends: [{ friendship_id: 1, user_id: 2, username: 'beto', avatar_url: null }],
    incoming: [{ request_id: 3, user_id: 4, username: 'caro', avatar_url: null }],
    outgoing: [],
    friendsCount: 1
  });
  socialAPI.respondFriendRequest.mockResolvedValue({ status: 'accepted' });
  socialAPI.getDirectThreads.mockResolvedValue({ threads: [] });
  socialAPI.getWatchParties.mockResolvedValue({ parties: [] });
});

test('SocialModal lista amigos y acepta solicitudes', async () => {
  mount(<SocialModal show onClose={jest.fn()} />);
  await flush();

  expect(container.textContent).toContain('Tus amigos (1)');
  expect(container.textContent).toContain('beto');
  expect(container.textContent).toContain('Solicitudes recibidas');
  expect(container.textContent).toContain('caro');

  await act(async () => {
    findButton('Aceptar').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(socialAPI.respondFriendRequest).toHaveBeenCalledWith(3, true);
});

test('SocialModal deriva a la página de clubes sin cargar clubes dentro del modal', async () => {
  const onOpenClubs = jest.fn();
  mount(<SocialModal show onClose={jest.fn()} onOpenClubs={onOpenClubs} />);
  await flush();

  expect(container.textContent).not.toContain('Crear club');
  act(() => {
    findButton('Ir a Clubes').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  expect(onOpenClubs).toHaveBeenCalledTimes(1);
});
