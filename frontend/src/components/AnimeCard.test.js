import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import AnimeCard from './AnimeCard';
import { ratingAPI, streamingAPI } from '../services/api';

jest.mock('../services/api', () => ({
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

async function waitForMenuAction() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 80));
  });
}

async function waitForCapsSave() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 450));
  });
}

function setInputValue(input, value) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function findButton(text) {
  return Array.from(container.querySelectorAll('button'))
    .find((button) => button.textContent.includes(text));
}

beforeEach(() => {
  ratingAPI.getAll.mockResolvedValue({ ratings: [] });
  streamingAPI.getServices.mockResolvedValue([]);
  streamingAPI.get.mockResolvedValue(null);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.clearAllMocks();
});

test('AnimeCard permite editar un anime en estado por_ver', async () => {
  mount(
    <AnimeCard
      anime={{ id: 1, nombre: 'One Piece', tipo: 'Shonen', estado: 'por_ver', capitulos_vistos: 0, calificacion: 0 }}
      isWatching={false}
      onUpdate={jest.fn()}
      onDelete={jest.fn()}
      isMobile
    />
  );

  const menuButton = container.querySelector('button[aria-label="Acciones del anime"]');
  act(() => {
    menuButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  expect(findButton('Editar')).toBeTruthy();
  expect(container.textContent).not.toContain('Ver detalle del anime');
});

test('AnimeCard permite finalizar sin calificación', async () => {
  const onUpdate = jest.fn().mockResolvedValue(true);
  mount(
    <AnimeCard
      anime={{ id: 3, nombre: 'Bleach', tipo: 'Shonen', estado: 'viendo', capitulos_vistos: 10, calificacion: 0 }}
      isWatching
      onUpdate={onUpdate}
      onDelete={jest.fn()}
      isMobile
    />
  );

  const menuButton = container.querySelector('button[aria-label="Acciones del anime"]');
  act(() => {
    menuButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  await act(async () => {
    findButton('Finalizado').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await waitForMenuAction();

  const finishButton = findButton('Finalizar sin calificar');
  expect(finishButton).toBeTruthy();

  await act(async () => {
    finishButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(onUpdate).toHaveBeenCalledWith(3, expect.objectContaining({
    estado: 'completado',
    calificacion: 0
  }));
});

test('AnimeCard suma capítulos aunque el valor llegue como string', async () => {
  const onUpdate = jest.fn().mockResolvedValue(true);
  mount(
    <AnimeCard
      anime={{ id: 5, nombre: 'Naruto', tipo: 'Shonen', estado: 'viendo', capitulos_vistos: '10', calificacion: 0 }}
      isWatching
      onUpdate={onUpdate}
      onDelete={jest.fn()}
      isMobile
    />
  );

  const plusButton = container.querySelector('button[aria-label="Sumar capítulo"]');
  await act(async () => {
    plusButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  expect(container.textContent).toContain('11');
  await waitForCapsSave();

  expect(onUpdate).toHaveBeenCalledTimes(1);
  expect(onUpdate).toHaveBeenCalledWith(5, expect.objectContaining({
    capitulos_vistos: 11
  }));
  expect(container.querySelector('.anime-details-overlay')).toBeNull();
});

test('AnimeCard agrupa clics rápidos en un solo guardado', async () => {
  const onUpdate = jest.fn().mockResolvedValue(true);
  mount(
    <AnimeCard
      anime={{ id: 8, nombre: 'Luffy', tipo: 'Shonen', estado: 'viendo', capitulos_vistos: 10, calificacion: 0 }}
      isWatching
      onUpdate={onUpdate}
      onDelete={jest.fn()}
      isMobile
    />
  );

  const plusButton = container.querySelector('button[aria-label="Sumar capítulo"]');
  await act(async () => {
    plusButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await act(async () => {
    plusButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  expect(container.textContent).toContain('12');
  await waitForCapsSave();

  expect(onUpdate).toHaveBeenCalledTimes(1);
  expect(onUpdate).toHaveBeenCalledWith(8, expect.objectContaining({
    capitulos_vistos: 12
  }));
});

test('AnimeCard permite escribir el número de capítulos en móvil', async () => {
  const onUpdate = jest.fn().mockResolvedValue(true);
  mount(
    <AnimeCard
      anime={{ id: 9, nombre: 'Zoro', tipo: 'Shonen', estado: 'viendo', capitulos_vistos: 10, calificacion: 0 }}
      isWatching
      onUpdate={onUpdate}
      onDelete={jest.fn()}
      isMobile
    />
  );

  const numberButton = container.querySelector('button[aria-label="Editar capítulos vistos"]');
  await act(async () => {
    numberButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  const input = container.querySelector('input[aria-label="Editar capítulos vistos"]');
  await act(async () => {
    setInputValue(input, '27');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(onUpdate).toHaveBeenCalledTimes(1);
  expect(onUpdate).toHaveBeenCalledWith(9, expect.objectContaining({
    capitulos_vistos: 27
  }));
  expect(container.querySelector('.anime-details-overlay')).toBeNull();
});

test('AnimeCard permite escribir el número de capítulos en escritorio y cancelar con Escape', async () => {
  const onUpdate = jest.fn().mockResolvedValue(true);
  mount(
    <AnimeCard
      anime={{ id: 10, nombre: 'Sanji', tipo: 'Shonen', estado: 'viendo', capitulos_vistos: 5, calificacion: 0 }}
      isWatching
      onUpdate={onUpdate}
      onDelete={jest.fn()}
      isMobile={false}
    />
  );

  const numberButton = container.querySelector('button[aria-label="Editar capítulos vistos"]');
  await act(async () => {
    numberButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  let input = container.querySelector('input[aria-label="Editar capítulos vistos"]');
  await act(async () => {
    setInputValue(input, '99');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await Promise.resolve();
  });
  await waitForCapsSave();
  expect(onUpdate).not.toHaveBeenCalled();
  expect(container.querySelector('input[aria-label="Editar capítulos vistos"]')).toBeNull();

  await act(async () => {
    container.querySelector('button[aria-label="Editar capítulos vistos"]')
      .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  input = container.querySelector('input[aria-label="Editar capítulos vistos"]');
  await act(async () => {
    setInputValue(input, '14');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(onUpdate).toHaveBeenCalledTimes(1);
  expect(onUpdate).toHaveBeenCalledWith(10, expect.objectContaining({
    capitulos_vistos: 14
  }));
  expect(container.querySelector('.anime-details-overlay')).toBeNull();
});

test('AnimeCard abre los detalles al tocar la fila en móvil', async () => {
  mount(
    <AnimeCard
      anime={{ id: 6, nombre: 'Naruto', tipo: 'Shonen', estado: 'viendo', capitulos_vistos: 2, calificacion: 0 }}
      isWatching
      onUpdate={jest.fn()}
      onDelete={jest.fn()}
      isMobile
    />
  );

  await act(async () => {
    container.firstElementChild.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(container.querySelector('.anime-details-overlay')).not.toBeNull();
});

test('AnimeCard abre los detalles al clickear la fila en escritorio', async () => {
  mount(
    <AnimeCard
      anime={{ id: 7, nombre: 'Bleach', tipo: 'Shonen', estado: 'completado', capitulos_vistos: 10, calificacion: 4 }}
      isWatching={false}
      onUpdate={jest.fn()}
      onDelete={jest.fn()}
      isMobile={false}
    />
  );

  const menuButton = container.querySelector('button[aria-label="Acciones del anime"]');
  act(() => {
    menuButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  expect(container.textContent).not.toContain('Ver detalle del anime');

  await act(async () => {
    container.firstElementChild.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(container.querySelector('.anime-details-overlay')).not.toBeNull();
});
