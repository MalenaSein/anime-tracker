import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import AnimeListsModal from './AnimeListsModal';
import { listAPI, ratingAPI, streamingAPI } from '../services/api';

jest.mock('../services/api', () => ({
  listAPI: {
    getAll: jest.fn(),
    get: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
    addItem: jest.fn(),
    removeItem: jest.fn()
  },
  ratingAPI: {
    getAll: jest.fn().mockResolvedValue({ ratings: [] }),
    set: jest.fn(),
    remove: jest.fn()
  },
  streamingAPI: {
    getServices: jest.fn().mockResolvedValue([]),
    get: jest.fn().mockResolvedValue(null),
    set: jest.fn(),
    remove: jest.fn()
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

beforeEach(() => {
  ratingAPI.getAll.mockResolvedValue({ ratings: [] });
  streamingAPI.getServices.mockResolvedValue([]);
  streamingAPI.get.mockResolvedValue(null);
  listAPI.getAll.mockResolvedValue([
    { id: 1, nombre: 'Favoritos', item_count: 1 }
  ]);
  listAPI.get.mockResolvedValue({
    id: 1,
    nombre: 'Favoritos',
    animes: [{ id: 9, nombre: 'Bleach', estado: 'viendo' }]
  });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.clearAllMocks();
});

test('AnimeListsModal carga y muestra las listas del usuario', async () => {
  mount(<AnimeListsModal show animes={[{ id: 9, nombre: 'Bleach' }]} onClose={jest.fn()} />);
  await flush();

  expect(listAPI.getAll).toHaveBeenCalled();
  expect(container.textContent).toContain('Favoritos');
  expect(container.textContent).toContain('Mis listas');
});

test('AnimeListsModal abre una lista y muestra sus animes', async () => {
  mount(<AnimeListsModal show animes={[{ id: 9, nombre: 'Bleach' }]} onClose={jest.fn()} />);
  await flush();

  const button = Array.from(container.querySelectorAll('button'))
    .find((node) => node.textContent.includes('Favoritos'));
  await act(async () => {
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await flush();

  expect(listAPI.get).toHaveBeenCalledWith(1);
  expect(container.textContent).toContain('Bleach');
});

test('AnimeListsModal crea una lista nueva', async () => {
  listAPI.create.mockResolvedValue({ id: 2, nombre: 'Maratón', animes: [] });
  mount(<AnimeListsModal show animes={[]} onClose={jest.fn()} />);
  await flush();

  const input = container.querySelector('input[aria-label="Nombre de la nueva lista"]');
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  await act(async () => {
    setter.call(input, 'Maratón');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });

  const form = input.closest('form');
  await act(async () => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await flush();

  expect(listAPI.create).toHaveBeenCalledWith('Maratón');
  expect(container.textContent).toContain('Maratón');
});

test('AnimeListsModal no se rompe si la lista creada no trae animes', async () => {
  listAPI.create.mockResolvedValue({ id: 3, nombre: 'Sin items' });
  mount(<AnimeListsModal show animes={[]} onClose={jest.fn()} />);
  await flush();

  const input = container.querySelector('input[aria-label="Nombre de la nueva lista"]');
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  await act(async () => {
    setter.call(input, 'Sin items');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });

  const form = input.closest('form');
  await act(async () => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await flush();

  expect(container.textContent).toContain('Sin items');
  expect(container.textContent).toContain('Esta lista está vacía.');
});

test('AnimeListsModal no renderiza nada si show es false', () => {
  mount(<AnimeListsModal show={false} animes={[]} onClose={jest.fn()} />);
  expect(container.textContent).toBe('');
});

test('AnimeListsModal abre los detalles al tocar un anime de la lista', async () => {
  mount(<AnimeListsModal show animes={[{ id: 9, nombre: 'Bleach' }]} onClose={jest.fn()} />);
  await flush();

  const listButton = Array.from(container.querySelectorAll('button'))
    .find((node) => node.textContent.includes('Favoritos'));
  await act(async () => {
    listButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await flush();

  await act(async () => {
    container.querySelector('.anime-lists-item').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(container.querySelector('.anime-details-overlay')).not.toBeNull();
});

test('AnimeListsModal no abre detalles al tocar el botón de quitar', async () => {
  listAPI.removeItem.mockResolvedValue({ id: 1, nombre: 'Favoritos', animes: [] });
  mount(<AnimeListsModal show animes={[{ id: 9, nombre: 'Bleach' }]} onClose={jest.fn()} />);
  await flush();

  const listButton = Array.from(container.querySelectorAll('button'))
    .find((node) => node.textContent.includes('Favoritos'));
  await act(async () => {
    listButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await flush();

  const removeButton = container.querySelector('button[aria-label="Quitar Bleach de la lista"]');
  await act(async () => {
    removeButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await flush();

  expect(listAPI.removeItem).toHaveBeenCalledWith(1, 9);
  expect(container.querySelector('.anime-details-overlay')).toBeNull();
});
