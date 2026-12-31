import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import InlineAd from './InlineAd';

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

test('InlineAd no renderiza nada para Premium', async () => {
  mount(<InlineAd entitlements={{ adsEnabled: false }} />);
  await flush();
  expect(container.querySelector('ins.adsbygoogle')).toBeNull();
  expect(window.adsbygoogle).toHaveLength(0);
});

test('InlineAd no renderiza nada sin entitlements', async () => {
  mount(<InlineAd />);
  await flush();
  expect(container.querySelector('.ad-inline')).toBeNull();
});

test('InlineAd renderiza la unidad in-feed y hace push', async () => {
  mount(<InlineAd entitlements={{ adsEnabled: true }} />);
  await flush();

  const ins = container.querySelector('ins.adsbygoogle');
  expect(ins).not.toBeNull();
  expect(ins.getAttribute('data-ad-format')).toBe('fluid');
  expect(ins.getAttribute('data-ad-layout-key')).toBe('-fb+5w+4e-db+86');
  expect(ins.getAttribute('data-ad-slot')).toBe('5529243284');
  expect(window.adsbygoogle).toHaveLength(1);
});
