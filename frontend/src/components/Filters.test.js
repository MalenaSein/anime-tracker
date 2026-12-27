import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import Filters from './Filters';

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

function findButton(text) {
  return Array.from(container.querySelectorAll('button'))
    .find((button) => button.textContent.includes(text));
}

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.clearAllMocks();
});

test('el buscador actualiza filters.search a medida que se escribe', () => {
  const setFilters = jest.fn();
  mount(
    <Filters
      filters={{ rating: '', sortBy: 'updated', search: '' }}
      setFilters={setFilters}
      isMobile={false}
    />
  );

  act(() => {
    findButton('Mostrar').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  const input = container.querySelector('#filter-search');
  expect(input).not.toBeNull();

  const valueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  act(() => {
    valueSetter.call(input, 'naruto');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });

  expect(setFilters).toHaveBeenCalledWith(expect.objectContaining({ search: 'naruto' }));
});

test('el botón de limpiar resetea la búsqueda sin tocar los demás filtros', () => {
  const setFilters = jest.fn();
  mount(
    <Filters
      filters={{ rating: '5', sortBy: 'name-asc', search: 'naruto' }}
      setFilters={setFilters}
      isMobile={true}
    />
  );

  act(() => {
    findButton('Mostrar').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  const clear = container.querySelector('button[aria-label="Limpiar búsqueda"]');
  expect(clear).not.toBeNull();

  act(() => {
    clear.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  expect(setFilters).toHaveBeenCalledWith({ rating: '5', sortBy: 'name-asc', search: '' });
});

test('el botón Limpiar resetea la búsqueda y los demás filtros', () => {
  const setFilters = jest.fn();
  mount(
    <Filters
      filters={{ rating: '5', sortBy: 'name-asc', search: 'naruto' }}
      setFilters={setFilters}
      isMobile={false}
    />
  );

  act(() => {
    findButton('Mostrar').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  act(() => {
    findButton('Limpiar').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  expect(setFilters).toHaveBeenCalledWith({ rating: '', sortBy: 'updated', search: '' });
});
