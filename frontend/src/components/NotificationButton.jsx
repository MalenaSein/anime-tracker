import React, { useState, useEffect } from 'react';
import { Bell, BellOff, BellRing, Loader2 } from 'lucide-react';
import { apiFetch } from '../services/api';
import { useI18n } from '../i18n';

// PUBLIC_URL es la base del sitio ('' en la raíz de producción y en localhost)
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
  const { t } = useI18n();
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
      if (!reg) return;
      const sub = await reg.pushManager.getSubscription();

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
    const perm = await Notification.requestPermission();
    setPermission(perm);
    if (perm !== 'granted') throw new Error(t('push.permissionDenied'));

    let reg = await navigator.serviceWorker.getRegistration();
    if (!reg) {
      reg = await navigator.serviceWorker.register(SW_URL);
    }

    const readyReg = await navigator.serviceWorker.ready;

    const resp = await apiFetch('/push/vapid-public-key');
    if (!resp.ok) throw new Error(t('push.vapidError', { status: resp.status }));
    const { publicKey } = await resp.json();
    if (!publicKey) throw new Error(t('push.vapidMissing'));

    const sub = await readyReg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey)
    });

    const token = localStorage.getItem('token');
    if (!token) throw new Error(t('push.noSession'));

    const saveResp = await apiFetch('/push/subscribe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(sub)
    });
    if (!saveResp.ok) {
      const err = await saveResp.json();
      throw new Error(t('push.saveError', { error: err.error }));
    }

    setSubscribed(true);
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
      <div className="menu-item menu-item-static" title={t('push.unsupportedTitle')}>
        <span className="menu-item-main">
          <BellOff size={16} />
          <span>{t('push.title')}</span>
        </span>
        <span className="menu-item-status">{t('push.unavailable')}</span>
      </div>
    );
  }

  const isActive = subscribed && permission === 'granted';
  const statusLabel = loading
    ? '...'
    : permission === 'denied'
      ? t('push.blocked')
      : isActive
        ? t('push.active')
        : t('push.inactive');

  return (
    <div className="notif-menu-item">
      <button
        type="button"
        onClick={handleToggle}
        disabled={loading || permission === 'denied'}
        title={
          permission === 'denied' ? t('push.blockedTitle') :
          isActive ? t('push.disable') : t('push.enable')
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
          <span>{t('push.title')}</span>
        </span>
        <span className={`menu-item-status ${isActive ? 'is-active' : ''}`}>
          {statusLabel}
        </span>
      </button>

      {permission === 'denied' && (
        <div className="menu-item-message">
          {t('push.blockedMessage')}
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
