import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import AddAnimeModal from './AddAnimeModal';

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

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.clearAllMocks();
});

test('AddAnimeModal no pide tipo y envía capítulos vacíos como 0', async () => {
  const onAdd = jest.fn().mockResolvedValue(true);
  mount(<AddAnimeModal show onClose={jest.fn()} onAdd={onAdd} />);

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

test('AddAnimeModal expone un diálogo accesible y asocia los labels', () => {
  mount(<AddAnimeModal show onClose={jest.fn()} onAdd={jest.fn()} />);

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
});
