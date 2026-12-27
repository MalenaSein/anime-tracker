import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import AnimeCard from './AnimeCard';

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

function findButton(text) {
  return Array.from(container.querySelectorAll('button'))
    .find((button) => button.textContent.includes(text));
}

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
  await flush();

  expect(onUpdate).toHaveBeenCalledWith(5, expect.objectContaining({
    capitulos_vistos: 11
  }));
});
