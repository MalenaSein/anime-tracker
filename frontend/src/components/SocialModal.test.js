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
    remove: jest.fn(),
    getPosts: jest.fn(),
    createPost: jest.fn(),
    deletePost: jest.fn(),
    getMessages: jest.fn(),
    createMessage: jest.fn(),
    deleteMessage: jest.fn()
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
  clubAPI.get.mockResolvedValue({
    id: 10,
    name: 'Otakus',
    description: 'Club de anime',
    owner_username: 'beto',
    member_count: 2,
    joined: true,
    members: [
      { user_id: 2, username: 'beto', role: 'owner', avatar_url: null },
      { user_id: 1, username: 'ana', role: 'member', avatar_url: null }
    ]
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
  clubAPI.getPosts.mockResolvedValue({
    posts: [{
      id: 7,
      club_id: 10,
      user_id: 2,
      username: 'beto',
      avatar_url: null,
      content: 'Publicación de bienvenida',
      created_at: '2026-12-25T10:00:00.000Z',
      can_delete: false
    }]
  });
  clubAPI.getMessages.mockResolvedValue({
    messages: [{
      id: 4,
      club_id: 10,
      user_id: 2,
      username: 'beto',
      avatar_url: null,
      content: 'Mensaje de bienvenida',
      created_at: '2026-12-25T10:01:00.000Z',
      can_delete: false
    }]
  });
  clubAPI.createMessage.mockResolvedValue({
    id: 5,
    club_id: 10,
    user_id: 1,
    username: 'ana',
    avatar_url: null,
    content: 'Hola a todos',
    created_at: '2026-12-25T10:02:00.000Z',
    can_delete: true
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

test('SocialModal muestra publicaciones y chat del club para miembros', async () => {
  const scrollSpy = jest.fn();
  Element.prototype.scrollIntoView = scrollSpy;
  mount(<SocialModal show user={{ username: 'ana', dbId: 1 }} onClose={jest.fn()} />);
  await flush();

  act(() => {
    findButton('Clubes').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  await act(async () => {
    findButton('Ver').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();
  await flush();

  expect(clubAPI.get).toHaveBeenCalledWith(10);
  expect(scrollSpy).toHaveBeenCalled();
  expect(clubAPI.getPosts).toHaveBeenCalledWith(10);
  expect(clubAPI.getMessages).toHaveBeenCalledWith(10);
  expect(container.textContent).toContain('Publicación de bienvenida');
  expect(container.textContent).toContain('Publicaciones');

  act(() => {
    findButton('Chat grupal').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  expect(container.textContent).toContain('Mensaje de bienvenida');

  const input = container.querySelector('input[aria-label="Mensaje para el chat del club"]');
  const valueSetter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value'
  ).set;
  await act(async () => {
    valueSetter.call(input, 'Hola a todos');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await Promise.resolve();
  });

  await act(async () => {
    input.closest('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await Promise.resolve();
  });
  await flush();

  expect(clubAPI.createMessage).toHaveBeenCalledWith(10, 'Hola a todos');
  expect(container.textContent).toContain('Hola a todos');
  delete Element.prototype.scrollIntoView;
});
