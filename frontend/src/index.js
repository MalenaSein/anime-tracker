import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import * as serviceWorkerRegistration from './serviceWorkerRegistration';

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// ============================================
// 🔥 ACTIVAR SERVICE WORKER PARA PWA
// ============================================
// Cambiamos de unregister() a register()
let waitingRegistration = null;
let reloadOnControllerChange = false;

function reloadOnce() {
  if (reloadOnControllerChange) return;
  reloadOnControllerChange = true;
  window.location.reload();
}

window.addEventListener('sw:apply-update', () => {
  if (!waitingRegistration) return;
  navigator.serviceWorker.addEventListener('controllerchange', reloadOnce, { once: true });

  if (waitingRegistration.waiting) {
    waitingRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
  } else {
    window.location.reload();
  }
});

serviceWorkerRegistration.register({
  onSuccess: () => {
    console.log('✅ PWA lista (shell offline disponible)');
  },
  onUpdate: (registration) => {
    console.log('🔄 Nueva versión disponible');
    waitingRegistration = registration;
    window.dispatchEvent(new CustomEvent('sw:update-available'));
  }
});