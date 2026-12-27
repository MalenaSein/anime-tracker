import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import AdSlot from './AdSlot';
import { adsAPI } from '../services/api';

jest.mock('../services/api', () => ({
  adsAPI: {
    getForSlot: jest.fn(),
    getConsent: jest.fn(),
    setConsent: jest.fn()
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

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.clearAllMocks();
});

test('AdSlot no renderiza nada si la publicidad está deshabilitada', async () => {
  mount(<AdSlot slot="sidebar" entitlements={{ adsEnabled: false }} />);
  await flush();
  expect(adsAPI.getForSlot).not.toHaveBeenCalled();
  expect(container.textContent).toBe('');
});

test('AdSlot carga y muestra el anuncio del slot', async () => {
  adsAPI.getForSlot.mockResolvedValue({
    ad: { title: 'Promo Anime', click_url: 'https://ads.example/click', body: 'Oferta' },
    needsConsent: false
  });

  mount(<AdSlot slot="sidebar" entitlements={{ adsEnabled: true }} />);
  await flush();

  expect(adsAPI.getForSlot).toHaveBeenCalledWith('sidebar');
  expect(container.textContent).toContain('Promo Anime');
  const link = container.querySelector('a');
  expect(link.getAttribute('href')).toBe('https://ads.example/click');
});

test('AdSlot pide consentimiento cuando el backend lo solicita', async () => {
  adsAPI.getForSlot.mockResolvedValue({ ad: null, needsConsent: true });

  mount(<AdSlot slot="sidebar" entitlements={{ adsEnabled: true }} />);
  await flush();

  expect(container.textContent).toContain('Podemos mostrar publicidad');
  expect(container.textContent).toContain('Permitir');
});
