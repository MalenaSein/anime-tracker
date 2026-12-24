import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import SocialModal from './SocialModal';
import { socialAPI, clubAPI } from '../services/api';

jest.mock('../services/api', () => ({
  socialAPI: {
    getFriends: jest.fn(),
    searchUsers: jest.fn(),
    sendFriendRequest: jest.fn(),
    respondFriendRequest: jest.fn(),
    removeFriend: jest.fn()
  },
  clubAPI: {
    getAll: jest.fn(),
    get: jest.fn(),
    create: jest.fn(),
    join: jest.fn(),
    leave: jest.fn(),
    remove: jest.fn()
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
  clubAPI.getAll.mockResolvedValue({
    clubs: [{
      id: 10,
      name: 'Otakus',
      description: 'Club de anime',
      owner_username: 'beto',
      member_count: 2,
      joined: false
    }]
  });
  clubAPI.join.mockResolvedValue({
    id: 10,
    name: 'Otakus',
    description: 'Club de anime',
    owner_username: 'beto',
    member_count: 3,
    joined: true,
    members: []
  });
});

test('SocialModal lista amigos y acepta solicitudes', async () => {
  mount(<SocialModal show user={{ username: 'ana', dbId: 1 }} onClose={jest.fn()} />);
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

test('SocialModal permite unirse a un club', async () => {
  mount(<SocialModal show user={{ username: 'ana', dbId: 1 }} onClose={jest.fn()} />);
  await flush();

  act(() => {
    findButton('Clubes').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  expect(container.textContent).toContain('Otakus');
  expect(container.textContent).toContain('Club de anime');

  await act(async () => {
    findButton('Unirme').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(clubAPI.join).toHaveBeenCalledWith(10);
});
