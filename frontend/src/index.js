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
serviceWorkerRegistration.register({
  onSuccess: () => {
    console.log('✅ PWA lista (shell offline disponible)');
  },
  onUpdate: (registration) => {
    console.log('🔄 Nueva versión disponible');
    if (!window.confirm('Hay una actualización disponible. ¿Recargar?')) return;

    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloaded) return;
      reloaded = true;
      window.location.reload();
    }, { once: true });

    if (registration.waiting) {
      registration.waiting.postMessage({ type: 'SKIP_WAITING' });
    } else {
      window.location.reload();
    }
  }
});