import { apiFetch } from './api';

export const unsubscribeFromPush = async () => {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;

  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    if (!sub) return;

    const endpoint = sub.endpoint;
    await sub.unsubscribe();
    await apiFetch('/push/unsubscribe', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint })
    });
  } catch (error) {
    console.error('[Notif] No se pudo desuscribir al cerrar sesión:', error);
  }
};

export default unsubscribeFromPush;
