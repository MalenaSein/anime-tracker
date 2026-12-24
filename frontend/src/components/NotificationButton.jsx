import React, { useState, useEffect } from 'react';
import { Bell, BellOff, BellRing, Loader2 } from 'lucide-react';
import { apiFetch } from '../services/api';

// PUBLIC_URL es /anime-tracker en GitHub Pages, '' en localhost
const SW_URL = (process.env.PUBLIC_URL || '') + '/sw-anime.js';

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
  return outputArray;
}

const NotificationButton = () => {
  const [subscribed, setSubscribed] = useState(false);
  const [permission, setPermission] = useState('default');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const supported = 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;

  useEffect(() => {
    if (!supported) return;
    setPermission(Notification.permission);
    checkExistingSubscription();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const checkExistingSubscription = async () => {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) { console.log('[Notif] No hay SW registrado'); return; }
      const sub = await reg.pushManager.getSubscription();
      console.log('[Notif] Suscripcion existente:', sub ? 'SI' : 'NO');

      // Reasociar la suscripción del navegador al usuario actual.
      // Evita que un usuario reciba las notificaciones de otra cuenta
      // que haya usado el mismo dispositivo.
      if (sub) {
        try {
          await apiFetch('/push/subscribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(sub)
          });
        } catch (error) {
          console.error('[Notif] No se pudo reasociar la suscripción:', error);
        }
      }

      setSubscribed(!!sub);
    } catch (e) {
      console.error('[Notif] Error verificando suscripcion:', e);
    }
  };

  const handleToggle = async () => {
    if (loading) return;
    setErrorMsg('');
    setLoading(true);
    try {
      if (subscribed) {
        await doUnsubscribe();
      } else {
        await doSubscribe();
      }
    } catch (e) {
      console.error('[Notif] Error:', e);
      setErrorMsg(e.message);
    } finally {
      setLoading(false);
    }
  };

  const doSubscribe = async () => {
    console.log('[Notif] 1. Solicitando permiso...');
    const perm = await Notification.requestPermission();
    setPermission(perm);
    if (perm !== 'granted') throw new Error('Permiso denegado');

    console.log('[Notif] 2. Buscando SW en:', SW_URL);
    let reg = await navigator.serviceWorker.getRegistration();
    if (!reg) {
      reg = await navigator.serviceWorker.register(SW_URL);
      console.log('[Notif] SW registrado:', reg.scope);
    }

    console.log('[Notif] 3. Esperando SW activo...');
    const readyReg = await navigator.serviceWorker.ready;

    console.log('[Notif] 4. Obteniendo clave VAPID...');
    const resp = await apiFetch('/push/vapid-public-key');
    if (!resp.ok) throw new Error(`Error VAPID (${resp.status})`);
    const { publicKey } = await resp.json();
    console.log('[Notif] Clave VAPID:', publicKey ? publicKey.substring(0,20)+'...' : 'NULL');
    if (!publicKey) throw new Error('VAPID_PUBLIC_KEY no configurada en el servidor');

    console.log('[Notif] 5. Suscribiendo...');
    const sub = await readyReg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey)
    });

    console.log('[Notif] 6. Guardando en backend...');
    const token = localStorage.getItem('token');
    if (!token) throw new Error('No hay sesion');

    const saveResp = await apiFetch('/push/subscribe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(sub)
    });
    if (!saveResp.ok) {
      const err = await saveResp.json();
      throw new Error(`Error guardando: ${err.error}`);
    }

    setSubscribed(true);
    console.log('[Notif] Suscripcion completada!');
  };

  const doUnsubscribe = async () => {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) { setSubscribed(false); return; }
    await sub.unsubscribe();
    const token = localStorage.getItem('token');
    if (token) {
      await apiFetch('/push/unsubscribe', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: sub.endpoint })
      });
    }
    setSubscribed(false);
  };

  if (!supported) {
    return (
      <div className="menu-item menu-item-static" title="Tu navegador no soporta notificaciones push">
        <span className="menu-item-main">
          <BellOff size={16} />
          <span>Notificaciones</span>
        </span>
        <span className="menu-item-status">No disponible</span>
      </div>
    );
  }

  const isActive = subscribed && permission === 'granted';
  const statusLabel = loading
    ? '...'
    : permission === 'denied'
      ? 'Bloqueadas'
      : isActive
        ? 'Activadas'
        : 'Desactivadas';

  return (
    <div className="notif-menu-item">
      <button
        type="button"
        onClick={handleToggle}
        disabled={loading || permission === 'denied'}
        title={
          permission === 'denied' ? 'Notificaciones bloqueadas en tu navegador' :
          isActive ? 'Desactivar notificaciones' : 'Activar notificaciones de episodios'
        }
        className="menu-item menu-item-button"
      >
        <span className="menu-item-main">
          {loading ? (
            <Loader2 size={16} style={{ animation: 'nb-spin 0.7s linear infinite' }} />
          ) : permission === 'denied' ? (
            <BellOff size={16} />
          ) : isActive ? (
            <BellRing size={16} />
          ) : (
            <Bell size={16} />
          )}
          <span>Notificaciones</span>
        </span>
        <span className={`menu-item-status ${isActive ? 'is-active' : ''}`}>
          {statusLabel}
        </span>
      </button>

      {permission === 'denied' && (
        <div className="menu-item-message">
          Habilitá las notificaciones desde la configuración del navegador.
        </div>
      )}
      {errorMsg && (
        <div className="menu-item-message menu-item-message-error">
          {errorMsg}
        </div>
      )}
      <style>{`@keyframes nb-spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
};

export default NotificationButton;
