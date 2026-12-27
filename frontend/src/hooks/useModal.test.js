import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import useModal from './useModal';

global.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

function Host({ onClose }) {
  const ref = useModal(onClose);
  return (
    <div ref={ref} role="dialog" aria-modal="true">
      <button id="first" type="button">Primero</button>
      <button id="last" type="button">Último</button>
    </div>
  );
}

function mount(element) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root.render(element);
  });
}

afterEach(() => {
  if (root) {
    act(() => root.unmount());
    root = null;
  }
  if (container) {
    container.remove();
    container = null;
  }
  jest.clearAllMocks();
});

test('useModal llama a onClose al presionar Escape', () => {
  const onClose = jest.fn();
  mount(<Host onClose={onClose} />);

  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  });

  expect(onClose).toHaveBeenCalledTimes(1);
});

test('useModal atrapa el foco entre el primer y el último elemento', () => {
  mount(<Host onClose={() => {}} />);
  const first = container.querySelector('#first');
  const last = container.querySelector('#last');

  first.focus();
  act(() => {
    first.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true }));
  });
  expect(document.activeElement).toBe(last);

  last.focus();
  act(() => {
    last.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
  });
  expect(document.activeElement).toBe(first);
});

test('useModal devuelve el foco al elemento previo al desmontar', () => {
  const trigger = document.createElement('button');
  document.body.appendChild(trigger);
  trigger.focus();

  mount(<Host onClose={() => {}} />);
  act(() => {
    container.querySelector('#last').focus();
  });
  act(() => {
    root.unmount();
  });
  root = null;

  expect(document.activeElement).toBe(trigger);

  trigger.remove();
});
