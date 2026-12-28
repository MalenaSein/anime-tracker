import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import SearchAnime from './SearchAnime';
import { animeAPI } from '../services/api';

jest.mock('../services/api', () => ({
  animeAPI: { search: jest.fn(), create: jest.fn(), news: jest.fn() }
}));

jest.mock('./NewsFeed', () => () => null);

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

async function typeAndSubmit(value) {
  const input = container.querySelector('input[aria-label="Buscar anime"]');
  const valueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  await act(async () => {
    valueSetter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await Promise.resolve();
  });
  await act(async () => {
    input.closest('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await Promise.resolve();
  });
  await flush();
}

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.clearAllMocks();
});

test('SearchAnime busca, muestra puntuaciones y agrega a la lista', async () => {
  animeAPI.search.mockResolvedValue({
    results: [{
      external_id: 'anilist:1',
      titulo: 'Naruto',
      puntuacion: 8.5,
      formato: 'TV',
      episodios: 220,
      anio: 2002,
      generos: 'Action, Adventure',
      en_lista: false
    }]
  });
  const onAdd = jest.fn().mockResolvedValue(true);
  mount(<SearchAnime onAdd={onAdd} />);

  await typeAndSubmit('Naruto');

  expect(animeAPI.search).toHaveBeenCalledWith('Naruto');
  expect(container.textContent).toContain('Naruto');
  expect(container.textContent).toContain('8.5');

  const addButton = Array.from(container.querySelectorAll('button'))
    .find((button) => button.textContent.includes('Agregar'));
  await act(async () => {
    addButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });
  await flush();

  expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ titulo: 'Naruto' }));
  expect(container.textContent).toContain('En tu lista');
});

test('SearchAnime muestra un mensaje cuando no hay resultados', async () => {
  animeAPI.search.mockResolvedValue({ results: [] });
  mount(<SearchAnime onAdd={jest.fn()} />);

  await typeAndSubmit('zzzz');

  expect(container.textContent).toContain('No se encontraron animes');
});
