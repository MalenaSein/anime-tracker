import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import FriendsPage from './FriendsPage';
import { socialAPI, clubAPI, profileAPI } from '../services/api';

jest.mock('../services/api', () => ({
  socialAPI: {
    getFriends: jest.fn(),
    getDirectThreads: jest.fn(),
    getWatchParties: jest.fn(),
    searchUsers: jest.fn(),
    sendFriendRequest: jest.fn(),
    respondFriendRequest: jest.fn(),
    removeFriend: jest.fn(),
    getDirectMessages: jest.fn(),
    sendDirectMessage: jest.fn()
  },
  clubAPI: {
    getAll: jest.fn(),
    get: jest.fn(),
    join: jest.fn(),
    leave: jest.fn(),
    create: jest.fn(),
    getInvitations: jest.fn(),
    getMyInvitations: jest.fn(),
    respondInvitation: jest.fn(),
    getPosts: jest.fn(),
    createPost: jest.fn(),
    setPostReaction: jest.fn(),
    removePostReaction: jest.fn(),
    getMessages: jest.fn(),
    createMessage: jest.fn()
  },
  profileAPI: {
    getPublic: jest.fn()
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
  clubAPI.getMyInvitations.mockResolvedValue({ invitations: [] });
  clubAPI.get.mockImplementation((id) => Promise.resolve({
    id,
    name: 'Otakus',
    description: 'Club de anime',
    owner_username: 'beto',
    member_count: 2,
    joined: true
  }));
  clubAPI.getPosts.mockResolvedValue({ posts: [] });
  clubAPI.getMessages.mockResolvedValue({ messages: [] });
  socialAPI.getDirectMessages.mockResolvedValue({ messages: [] });
  socialAPI.sendDirectMessage.mockResolvedValue({ id: 1, content: 'hola', mine: true });
  profileAPI.getPublic.mockResolvedValue({
    profile: { username: 'beto', avatar_url: null, banner_url: null, bio: '', accent_color: null },
    progress: { level: 1, totalXp: 0, xpIntoLevel: 0, xpForNextLevel: 100 },
    achievements: [],
    reviews: []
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

test('FriendsPage muestra invitaciones y separa clubes privados y públicos', async () => {
  clubAPI.getAll.mockResolvedValue({
    clubs: [
      { id: 10, name: 'Otakus', description: 'Club de anime', owner_username: 'beto', member_count: 2, joined: true, is_private: true },
      { id: 11, name: 'Shonen Fans', description: 'Público', owner_username: 'beto', member_count: 9, joined: false, is_private: false }
    ],
    nextOffset: null,
    hasMore: false
  });
  clubAPI.getMyInvitations.mockResolvedValue({
    invitations: [{
      id: 3,
      club_id: 12,
      club_name: 'Club Secreto',
      inviter_username: 'beto',
      is_private: true,
      member_count: 1
    }]
  });

  mount(<FriendsPage user={{ id: 1, username: 'ana' }} onBack={jest.fn()} />);
  await flush();

  act(() => {
    findButton('Clubes').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await flush();

  expect(container.textContent).toContain('Mis clubes');
  expect(container.textContent).toContain('Clubes públicos');
  expect(container.textContent).toContain('Shonen Fans');
  expect(container.textContent).toContain('Invitaciones (1)');
  expect(container.textContent).toContain('Club Secreto');

  clubAPI.respondInvitation.mockResolvedValue({
    status: 'accepted',
    club: { id: 12, name: 'Club Secreto', owner_username: 'beto', member_count: 2, joined: true, is_private: true }
  });
  await act(async () => {
    findButton('Aceptar').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(clubAPI.respondInvitation).toHaveBeenCalledWith(3, true);
});

test('FriendsPage abre publicaciones al tocar un club unido y el perfil desde el nombre del grupo', async () => {
  mount(<FriendsPage user={{ id: 1, username: 'ana' }} onBack={jest.fn()} />);
  await flush();

  act(() => {
    findButton('Clubes').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await flush();

  const clubItem = container.querySelector('.wa-club-item');
  expect(clubItem).not.toBeNull();
  await act(async () => {
    clubItem.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(clubAPI.getPosts).toHaveBeenCalled();
  expect(container.querySelector('.wa-club-feed-modal')).not.toBeNull();
  expect(container.querySelector('.wa-club-profile-modal')).toBeNull();

  const groupTitle = container.querySelector('.wa-club-group-title');
  expect(groupTitle).not.toBeNull();
  await act(async () => {
    groupTitle.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(container.querySelector('.wa-club-profile-modal')).not.toBeNull();
});

test('FriendsPage abre el perfil al tocar un club no unido', async () => {
  clubAPI.getAll.mockResolvedValue({
    clubs: [{
      id: 11,
      name: 'Shonen Fans',
      description: 'Público',
      owner_username: 'beto',
      member_count: 9,
      joined: false,
      is_private: false
    }],
    nextOffset: null,
    hasMore: false
  });

  mount(<FriendsPage user={{ id: 1, username: 'ana' }} onBack={jest.fn()} />);
  await flush();

  act(() => {
    findButton('Clubes').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await flush();

  const clubItem = container.querySelector('.wa-club-item');
  expect(clubItem).not.toBeNull();
  await act(async () => {
    clubItem.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(container.querySelector('.wa-club-profile-modal')).not.toBeNull();
  expect(container.querySelector('.wa-club-feed-modal')).toBeNull();
  expect(clubAPI.getPosts).not.toHaveBeenCalled();
});

test('FriendsPage posiciona el menú de amigo con position fixed dentro del viewport', async () => {
  const originalMatchMedia = window.matchMedia;
  const originalInnerWidth = Object.getOwnPropertyDescriptor(window, 'innerWidth');
  const originalInnerHeight = Object.getOwnPropertyDescriptor(window, 'innerHeight');
  const originalOffsetWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth');
  const originalOffsetHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight');
  const originalGetBoundingClientRect = HTMLElement.prototype.getBoundingClientRect;

  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 700 });
  window.matchMedia = jest.fn(() => ({
    matches: true,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn()
  }));
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
    configurable: true,
    get() { return this.classList.contains('wa-menu-dropdown') ? 160 : 0; }
  });
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
    configurable: true,
    get() { return this.classList.contains('wa-menu-dropdown') ? 130 : 0; }
  });
  HTMLElement.prototype.getBoundingClientRect = function getBoundingClientRect() {
    if (this.title === 'Menú') {
      return { top: 660, bottom: 684, left: 340, right: 374, width: 34, height: 24, x: 340, y: 660, toJSON() {} };
    }
    return originalGetBoundingClientRect.call(this);
  };

  try {
    mount(<FriendsPage user={{ id: 1, username: 'ana' }} onBack={jest.fn()} />);
    await flush();

    act(() => {
      container.querySelector('button[title="Menú"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const dropdown = container.querySelector('.wa-menu-dropdown');
    expect(dropdown).not.toBeNull();
    expect(dropdown.style.position).toBe('fixed');
    expect(dropdown.style.top).toBe('524px');
    expect(dropdown.style.left).toBe('214px');
  } finally {
    window.matchMedia = originalMatchMedia;
    if (originalInnerWidth) Object.defineProperty(window, 'innerWidth', originalInnerWidth);
    if (originalInnerHeight) Object.defineProperty(window, 'innerHeight', originalInnerHeight);
    if (originalOffsetWidth) Object.defineProperty(HTMLElement.prototype, 'offsetWidth', originalOffsetWidth);
    if (originalOffsetHeight) Object.defineProperty(HTMLElement.prototype, 'offsetHeight', originalOffsetHeight);
    HTMLElement.prototype.getBoundingClientRect = originalGetBoundingClientRect;
  }
});

test('FriendsPage abre el perfil al tocar el nombre en la cabecera del chat privado', async () => {
  mount(<FriendsPage user={{ id: 1, username: 'ana' }} onBack={jest.fn()} />);
  await flush();

  await act(async () => {
    container.querySelector('.wa-friend-item').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  const titleButton = container.querySelector('.direct-chat-title-btn');
  expect(titleButton).not.toBeNull();
  expect(titleButton.textContent).toContain('beto');

  await act(async () => {
    titleButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(profileAPI.getPublic).toHaveBeenCalledWith('beto');
  expect(container.textContent).toContain('Perfil de @beto');
});

test('FriendsPage muestra el contador de no leídos junto al menú y lo limita a 9+', async () => {
  socialAPI.getDirectThreads.mockResolvedValue({ threads: [{ friend_id: 2, unread: 12 }] });

  mount(<FriendsPage user={{ id: 1, username: 'ana' }} onBack={jest.fn()} />);
  await flush();

  const actions = container.querySelector('.wa-friend-actions');
  const badge = actions.querySelector('.wa-unread-badge');
  expect(badge).not.toBeNull();
  expect(badge.textContent).toBe('9+');
  expect(container.querySelector('.wa-friend-item').classList.contains('wa-friend-unread')).toBe(true);
});

test('FriendsPage limpia el contador al abrir el chat y recarga los hilos al cerrarlo', async () => {
  socialAPI.getDirectThreads
    .mockResolvedValueOnce({ threads: [{ friend_id: 2, unread: 1 }] })
    .mockResolvedValue({ threads: [{ friend_id: 2, unread: 0 }] });

  mount(<FriendsPage user={{ id: 1, username: 'ana' }} onBack={jest.fn()} />);
  await flush();

  expect(container.querySelector('.wa-unread-badge').textContent).toBe('1');

  await act(async () => {
    container.querySelector('.wa-friend-item').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(container.querySelector('.wa-unread-badge')).toBeNull();

  await act(async () => {
    container.querySelector('.direct-chat-modal .anime-details-close').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(socialAPI.getDirectThreads).toHaveBeenCalledTimes(2);
  expect(container.querySelector('.wa-unread-badge')).toBeNull();
});

test('FriendsPage muestra la imagen y una sola barra de reacciones por post, y abre el visor', async () => {
  const imageUrl = 'https://api.example.com/uploads/club-posts/5-abc.png';
  clubAPI.getPosts.mockResolvedValue({
    posts: [
      {
        id: 21, club_id: 10, user_id: 2, username: 'beto', content: 'Con imagen',
        image_url: imageUrl, created_at: '2026-12-25T10:00:00.000Z',
        reactions: { like: 2, love: 1 }, my_reaction: 'love'
      },
      {
        id: 22, club_id: 10, user_id: 2, username: 'beto', content: 'Solo texto',
        image_url: null, created_at: '2026-12-25T09:00:00.000Z',
        reactions: {}, my_reaction: null
      }
    ]
  });

  mount(<FriendsPage user={{ id: 1, username: 'ana' }} onBack={jest.fn()} />);
  await flush();
  act(() => {
    findButton('Clubes').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await flush();
  await act(async () => {
    container.querySelector('.wa-club-item').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  const items = container.querySelectorAll('.wa-club-feed-item');
  expect(items).toHaveLength(2);
  expect(items[0].querySelectorAll('.wa-club-post-reactions')).toHaveLength(1);
  expect(items[1].querySelectorAll('.wa-club-post-reactions')).toHaveLength(1);
  expect(items[0].querySelector('.wa-club-feed-image').getAttribute('src')).toBe(imageUrl);
  expect(items[1].querySelector('.wa-club-post-media')).toBeNull();

  const openImage = items[0].querySelector('.wa-club-post-image-btn');
  await act(async () => {
    openImage.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  const viewer = container.querySelector('.wa-image-viewer');
  expect(viewer).not.toBeNull();
  expect(viewer.querySelector('img').getAttribute('src')).toBe(imageUrl);
  expect(viewer.querySelectorAll('.wa-club-post-reactions')).toHaveLength(1);
  expect(viewer.querySelectorAll('.wa-reaction-chip')).toHaveLength(2);

  act(() => {
    viewer.querySelector('.wa-image-viewer-close').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  expect(container.querySelector('.wa-image-viewer')).toBeNull();
});

test('FriendsPage agrega una reacción y permite quitarla sin recargar el feed', async () => {
  clubAPI.getPosts.mockResolvedValue({
    posts: [{
      id: 21, club_id: 10, user_id: 2, username: 'beto', content: 'Reaccionable',
      image_url: null, created_at: '2026-12-25T10:00:00.000Z',
      reactions: { like: 2 }, my_reaction: null
    }]
  });
  clubAPI.setPostReaction.mockResolvedValue({
    post_id: 21,
    reactions: { like: 2, love: 1 },
    my_reaction: 'love'
  });
  clubAPI.removePostReaction.mockResolvedValue({
    post_id: 21,
    reactions: { love: 1 },
    my_reaction: null
  });

  mount(<FriendsPage user={{ id: 1, username: 'ana' }} onBack={jest.fn()} />);
  await flush();
  act(() => {
    findButton('Clubes').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await flush();
  await act(async () => {
    container.querySelector('.wa-club-item').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(container.querySelectorAll('.wa-reaction-chip')).toHaveLength(1);

  act(() => {
    container.querySelector('.wa-reaction-picker-trigger').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  const loveOption = document.querySelector('button[aria-label="Reaccionar con Me encanta"]');
  expect(loveOption).not.toBeNull();
  await act(async () => {
    loveOption.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(clubAPI.setPostReaction).toHaveBeenCalledWith(10, 21, 'love');
  expect(container.querySelectorAll('.wa-reaction-chip')).toHaveLength(2);
  const mine = container.querySelector('.wa-reaction-chip.is-mine');
  expect(mine.textContent).toContain('❤️');
  expect(mine.textContent).toContain('1');

  await act(async () => {
    mine.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(clubAPI.removePostReaction).toHaveBeenCalledWith(10, 21);
  expect(container.querySelectorAll('.wa-reaction-chip')).toHaveLength(1);
  expect(container.querySelector('.wa-reaction-chip.is-mine')).toBeNull();
  expect(container.querySelector('.wa-reaction-chip').textContent).toContain('1');
});

test('FriendsPage permite escribir y enviar un post desde el composer del club', async () => {
  mount(<FriendsPage user={{ id: 1, username: 'ana' }} onBack={jest.fn()} />);
  await flush();

  act(() => {
    findButton('Clubes').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await flush();

  await act(async () => {
    container.querySelector('.wa-club-item').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(container.querySelector('.wa-club-feed-modal')).not.toBeNull();

  const attach = container.querySelector('.wa-club-post-attach input[type="file"]');
  expect(attach).not.toBeNull();
  expect(attach.getAttribute('accept')).toContain('image');

  const input = container.querySelector('.wa-club-post-input');
  const sendButton = container.querySelector('.wa-club-post-send');
  expect(sendButton.disabled).toBe(true);

  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(input, 'Nuevo post');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });

  clubAPI.createPost.mockResolvedValue({ id: 1, content: 'Nuevo post' });

  await act(async () => {
    sendButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(clubAPI.createPost).toHaveBeenCalledWith(10, 'Nuevo post', undefined);
});
