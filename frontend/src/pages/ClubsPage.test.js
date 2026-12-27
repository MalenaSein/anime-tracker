import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ClubsPage from './ClubsPage';
import { clubAPI } from '../services/api';

jest.mock('../services/api', () => ({
  clubAPI: {
    getAll: jest.fn(),
    get: jest.fn(),
    create: jest.fn(),
    join: jest.fn(),
    leave: jest.fn(),
    remove: jest.fn(),
    invite: jest.fn(),
    getInvitations: jest.fn(),
    getMyInvitations: jest.fn(),
    respondInvitation: jest.fn(),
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
  clubAPI.getMyInvitations.mockResolvedValue({ invitations: [] });
  clubAPI.getInvitations.mockResolvedValue({ invitations: [] });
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

test('ClubsPage permite unirse a un club', async () => {
  mount(<ClubsPage user={{ username: 'ana', dbId: 1 }} onBack={jest.fn()} />);
  await flush();

  expect(container.textContent).toContain('Otakus');
  expect(container.textContent).toContain('Club de anime');

  await act(async () => {
    findButton('Unirme').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(clubAPI.join).toHaveBeenCalledWith(10);
});

test('ClubsPage muestra publicaciones y chat del club para miembros', async () => {
  const scrollSpy = jest.fn();
  Element.prototype.scrollIntoView = scrollSpy;
  mount(<ClubsPage user={{ username: 'ana', dbId: 1 }} onBack={jest.fn()} />);
  await flush();

  await act(async () => {
    findButton('Otakus').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();
  await flush();

  expect(clubAPI.get).toHaveBeenCalledWith(10);
  expect(scrollSpy).toHaveBeenCalled();
  expect(clubAPI.getPosts).toHaveBeenCalledWith(10, { limit: 30, before: null });
  expect(clubAPI.getMessages).toHaveBeenCalledWith(10, { limit: 50 });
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

test('ClubsPage abre directamente el club indicado por la URL', async () => {
  mount(<ClubsPage user={{ username: 'ana', dbId: 1 }} initialClubId={10} onBack={jest.fn()} />);
  await flush();
  await flush();

  expect(clubAPI.get).toHaveBeenCalledWith(10);
  expect(clubAPI.getPosts).toHaveBeenCalledWith(10);
  expect(container.textContent).toContain('Otakus');
  expect(container.textContent).toContain('Publicación de bienvenida');
});

test('ClubsPage busca clubes en el servidor con debounce', async () => {
  mount(<ClubsPage user={{ username: 'ana', dbId: 1 }} onBack={jest.fn()} />);
  await flush();
  clubAPI.getAll.mockClear();

  const input = container.querySelector('input[aria-label="Filtrar clubes"]');
  const valueSetter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value'
  ).set;
  await act(async () => {
    valueSetter.call(input, 'ota');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await Promise.resolve();
  });

  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 350));
  });
  await flush();

  expect(clubAPI.getAll).toHaveBeenCalledWith('ota');
});

test('ClubsPage separa clubes privados y públicos en la barra lateral', async () => {
  clubAPI.getAll.mockResolvedValue({
    clubs: [
      { id: 20, name: 'Público Anime', owner_username: 'beto', member_count: 5, joined: false, is_private: false },
      { id: 21, name: 'Privado Amigos', owner_username: 'beto', member_count: 2, joined: true, is_private: true }
    ]
  });
  mount(<ClubsPage user={{ username: 'ana', dbId: 1 }} onBack={jest.fn()} />);
  await flush();

  expect(container.textContent).toContain('Mis clubes');
  expect(container.textContent).toContain('Clubes públicos');
  expect(container.textContent).toContain('Público Anime');
  expect(container.textContent).toContain('Privado Amigos');
  expect(container.textContent).toContain('Privado ·');
});

test('ClubsPage acepta invitaciones pendientes', async () => {
  clubAPI.getMyInvitations.mockResolvedValue({
    invitations: [{
      id: 3,
      club_id: 30,
      club_name: 'Solo Amigos',
      inviter_username: 'beto',
      is_private: true,
      member_count: 1
    }]
  });
  clubAPI.respondInvitation.mockResolvedValue({
    status: 'accepted',
    club: {
      id: 30,
      name: 'Solo Amigos',
      owner_username: 'beto',
      member_count: 2,
      joined: true,
      is_private: true
    }
  });
  mount(<ClubsPage user={{ username: 'ana', dbId: 1 }} onBack={jest.fn()} />);
  await flush();

  expect(container.textContent).toContain('Invitaciones (1)');
  expect(container.textContent).toContain('Solo Amigos');

  await act(async () => {
    container
      .querySelector('button[aria-label="Aceptar invitación a Solo Amigos"]')
      .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(clubAPI.respondInvitation).toHaveBeenCalledWith(3, true);
});
