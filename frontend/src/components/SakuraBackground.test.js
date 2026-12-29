import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import SakuraBackground from './SakuraBackground';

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

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

test('SakuraBackground es una capa decorativa sin elementos interactivos', () => {
  mount(<SakuraBackground />);

  const background = container.querySelector('.sakura-bg');
  expect(background).not.toBeNull();
  expect(background.getAttribute('aria-hidden')).toBe('true');
  expect(container.querySelectorAll('button, a, input, select, textarea')).toHaveLength(0);
  expect(container.querySelectorAll('.sakura-petal-track')).toHaveLength(12);
  expect(container.querySelectorAll('.sakura-petal-track:not(.sakura-petal-track--optional)')).toHaveLength(7);
  expect(container.querySelectorAll('.sakura-static-petal')).toHaveLength(6);
});

test('SakuraBackground mantiene una configuración estable entre renders', () => {
  mount(<SakuraBackground />);

  const firstPetal = container.querySelector('[data-petal="p1"]');
  expect(firstPetal.style.getPropertyValue('--sakura-duration')).toBe('23s');
  expect(firstPetal.style.getPropertyValue('--sakura-drift')).toBe('-10vw');
  expect(firstPetal.style.getPropertyValue('--sakura-opacity')).toBe('0.62');
});
