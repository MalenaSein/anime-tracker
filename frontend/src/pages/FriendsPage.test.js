import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import FriendsPage from './FriendsPage';
import { socialAPI, clubAPI } from '../services/api';

jest.mock('../services/api', () => ({
  socialAPI: {
    getFriends: jest.fn(),
    getDirectThreads: jest.fn(),
    getWatchParties: jest.fn(),
    searchUsers: jest.fn(),
    sendFriendRequest: jest.fn(),
    respondFriendRequest: jest.fn(),
    removeFriend: jest.fn()
  },
  clubAPI: {
    getAll: jest.fn(),
    join: jest.fn(),
    leave: jest.fn(),
    create: jest.fn(),
    getPosts: jest.fn(),
    createPost: jest.fn(),
    getMessages: jest.fn(),
    createMessage: jest.fn()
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
  socialAPI.getFriends.mockResolvedValue({
    friends: [{
      friendship_id: 5,
      user_id: 2,
      username: 'beto',
      avatar_url: null
    }],
    incoming: [],
    outgoing: [],
    friendsCount: 1
  });
  socialAPI.getDirectThreads.mockResolvedValue({ threads: [] });
  socialAPI.getWatchParties.mockResolvedValue({ parties: [] });
  clubAPI.getAll.mockResolvedValue({
    clubs: [{
      id: 10,
      name: 'Otakus',
      description: 'Club de anime',
      owner_username: 'beto',
      member_count: 2,
      joined: true
    }],
    nextOffset: null,
    hasMore: false
  });
  window.confirm = jest.fn(() => false);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.clearAllMocks();
});

test('FriendsPage muestra las pestañas Amigos y Clubes con el mismo patrón de tabs', async () => {
  mount(<FriendsPage user={{ id: 1, username: 'ana' }} onBack={jest.fn()} />);
  await flush();

  const tabs = Array.from(container.querySelectorAll('.wa-tabs .nav-tab'))
    .map((button) => button.textContent.trim());
  expect(tabs).toEqual(['Amigos', 'Clubes']);
  expect(container.querySelector('.wa-friends-list .wa-friend-item')).not.toBeNull();
});

test('FriendsPage muestra el botón Salir de clubes con icono mobile y texto desktop', async () => {
  mount(<FriendsPage user={{ id: 1, username: 'ana' }} onBack={jest.fn()} />);
  await flush();

  act(() => {
    findButton('Clubes').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await flush();

  const leaveButton = container.querySelector('button[aria-label="Salir de Otakus"]');
  expect(leaveButton).not.toBeNull();
  expect(leaveButton.querySelector('svg.wa-club-leave-icon')).not.toBeNull();
  expect(leaveButton.querySelector('.wa-club-leave-label').textContent).toBe('Salir');
  expect(leaveButton.getAttribute('title')).toBe('Salir de Otakus');

  act(() => {
    leaveButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  expect(window.confirm).toHaveBeenCalledWith('¿Salir del club Otakus?');
});
