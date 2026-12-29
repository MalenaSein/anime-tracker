import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import InAppNotification from './InAppNotification';
import { I18nProvider } from '../i18n';

global.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

function mount(element) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root.render(<I18nProvider initialLanguage="es">{element}</I18nProvider>);
  });
}

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

test('InAppNotification muestra la foto de quien envía el mensaje', () => {
  const onOpen = jest.fn();
  const onDismiss = jest.fn();
  mount(
    <InAppNotification
      notification={{
        title: 'ana',
        body: 'Hola, ¿viste el capítulo?',
        icon: 'https://api.example.com/uploads/avatars/ana.png'
      }}
      onOpen={onOpen}
      onDismiss={onDismiss}
    />
  );

  const image = container.querySelector('.in-app-notification-avatar img');
  expect(image).toBeTruthy();
  expect(image.getAttribute('src')).toBe('https://api.example.com/uploads/avatars/ana.png');
  expect(container.textContent).toContain('ana');
  expect(container.textContent).toContain('Hola, ¿viste el capítulo?');

  const viewButton = Array.from(container.querySelectorAll('button'))
    .find((button) => button.textContent === 'Ver');
  act(() => {
    viewButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  expect(onOpen).toHaveBeenCalledTimes(1);
});
