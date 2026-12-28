import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import AddAnimeModal from './AddAnimeModal';
import { streamingAPI } from '../services/api';

jest.mock('../services/api', () => ({
  streamingAPI: { getServices: jest.fn() }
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

function setInputValue(input, value) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function findButton(text) {
  return Array.from(container.querySelectorAll('button'))
    .find((button) => button.textContent.includes(text));
}

async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function setSelectValue(select, value) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
  setter.call(select, value);
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

beforeEach(() => {
  streamingAPI.getServices.mockResolvedValue([
    { id: 1, nombre: 'Netflix' },
    { id: 2, nombre: 'Crunchyroll' }
  ]);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.clearAllMocks();
});

test('AddAnimeModal no pide tipo y envía capítulos vacíos como 0', async () => {
  const onAdd = jest.fn().mockResolvedValue(true);
  mount(<AddAnimeModal show onClose={jest.fn()} onAdd={onAdd} />);
  await flush();

  expect(container.textContent).not.toContain('Tipo de Anime');

  const capsInput = container.querySelector('input[type="number"]');
  expect(capsInput.value).toBe('');

  const nameInput = container.querySelector('input[type="text"]');
  act(() => {
    setInputValue(nameInput, 'Naruto');
  });

  await act(async () => {
    findButton('Agregar').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  expect(onAdd).toHaveBeenCalledWith({ nombre: 'Naruto', capitulos_vistos: 0 });

  act(() => {
    setInputValue(nameInput, 'Bleach');
    setInputValue(capsInput, '12');
  });

  await act(async () => {
    findButton('Agregar').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  expect(onAdd).toHaveBeenLastCalledWith({ nombre: 'Bleach', capitulos_vistos: 12 });
});

test('AddAnimeModal expone un diálogo accesible y asocia los labels', async () => {
  mount(<AddAnimeModal show onClose={jest.fn()} onAdd={jest.fn()} />);
  await flush();

  const dialog = container.querySelector('[role="dialog"]');
  expect(dialog).not.toBeNull();
  expect(dialog.getAttribute('aria-modal')).toBe('true');
  expect(dialog.getAttribute('aria-labelledby')).toBe('add-anime-title');

  const nameLabel = container.querySelector('label[for="add-anime-nombre"]');
  const nameInput = container.querySelector('#add-anime-nombre');
  expect(nameLabel).not.toBeNull();
  expect(nameLabel.textContent).toContain('Nombre');
  expect(nameInput).not.toBeNull();

  const capsInput = container.querySelector('#add-anime-capitulos');
  expect(capsInput).not.toBeNull();

  const streamingSelect = container.querySelector('#add-anime-streaming');
  expect(streamingSelect).not.toBeNull();
});

test('AddAnimeModal guarda el servicio de streaming con URL opcional', async () => {
  const onAdd = jest.fn().mockResolvedValue(true);
  mount(<AddAnimeModal show onClose={jest.fn()} onAdd={onAdd} />);
  await flush();

  const nameInput = container.querySelector('input[type="text"]');
  const streamingSelect = container.querySelector('#add-anime-streaming');
  const urlInput = container.querySelector('#add-anime-streaming-url');

  act(() => {
    setInputValue(nameInput, 'Naruto');
    setSelectValue(streamingSelect, '1');
    setInputValue(urlInput, 'https://www.netflix.com/title/80000682');
  });

  await act(async () => {
    findButton('Agregar').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  expect(onAdd).toHaveBeenCalledWith({
    nombre: 'Naruto',
    capitulos_vistos: 0,
    streaming_service_id: 1,
    streaming_url: 'https://www.netflix.com/title/80000682'
  });

  act(() => {
    setInputValue(nameInput, 'Bleach');
    setSelectValue(streamingSelect, '2');
  });

  await act(async () => {
    findButton('Agregar').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  expect(onAdd).toHaveBeenLastCalledWith({
    nombre: 'Bleach',
    capitulos_vistos: 0,
    streaming_service_id: 2,
    streaming_url: ''
  });
});

test('AddAnimeModal valida URL sin servicio y URLs inválidas', async () => {
  const onAdd = jest.fn().mockResolvedValue(true);
  mount(<AddAnimeModal show onClose={jest.fn()} onAdd={onAdd} />);
  await flush();

  const nameInput = container.querySelector('input[type="text"]');
  const streamingSelect = container.querySelector('#add-anime-streaming');
  const urlInput = container.querySelector('#add-anime-streaming-url');

  act(() => {
    setInputValue(nameInput, 'Naruto');
    setInputValue(urlInput, 'https://www.netflix.com/title/1');
  });

  await act(async () => {
    findButton('Agregar').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  expect(onAdd).not.toHaveBeenCalled();
  expect(container.textContent).toContain('Elegí un servicio para guardar la URL');

  act(() => {
    setSelectValue(streamingSelect, '1');
    setInputValue(urlInput, 'http://www.netflix.com/title/1');
  });

  await act(async () => {
    findButton('Agregar').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  expect(onAdd).not.toHaveBeenCalled();
  expect(container.textContent).toContain('La URL debe comenzar con https://');
});
