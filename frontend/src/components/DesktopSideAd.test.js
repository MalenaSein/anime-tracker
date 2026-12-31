import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import DesktopSideAd from './DesktopSideAd';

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

beforeEach(() => {
  window.adsbygoogle = [];
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

test('DesktopSideAd no renderiza nada para usuarios Premium', async () => {
  mount(<DesktopSideAd variant="app" entitlements={{ adsEnabled: false, premium: true }} />);
  await flush();
  expect(container.querySelector('ins.adsbygoogle')).toBeNull();
  expect(window.adsbygoogle).toHaveLength(0);
});

test('DesktopSideAd renderiza la unidad y hace push en la versión auth', async () => {
  mount(<DesktopSideAd variant="auth" />);
  await flush();

  const ins = container.querySelector('ins.adsbygoogle');
  expect(ins).not.toBeNull();
  expect(ins.getAttribute('data-ad-client')).toBe('ca-pub-2983536357471198');
  expect(ins.getAttribute('data-ad-slot')).toBe('9224055061');
  expect(window.adsbygoogle).toHaveLength(1);
});

test('DesktopSideAd renderiza para usuarios gratis con anuncios', async () => {
  mount(<DesktopSideAd variant="app" entitlements={{ adsEnabled: true }} />);
  await flush();

  expect(container.querySelector('.ad-rail--app')).not.toBeNull();
  expect(window.adsbygoogle).toHaveLength(1);
});
