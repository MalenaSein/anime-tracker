import React, { useState, useEffect } from 'react';
import { onIdTokenChanged } from 'firebase/auth';
import { auth } from './config/firebase';
import { I18nProvider, useI18n } from './i18n';
import { authAPI, profileAPI } from './services/api';
import { unsubscribeFromPush } from './services/push';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import ForgotPassword from './pages/ForgotPassword';
import VerifyEmail from './pages/VerifyEmail';
import { clearNavStorage, clearNavUrl } from './utils/navigation';
import { usernameFromEmail } from './utils/user';

const LoadingScreen = () => {
  const { t } = useI18n();
  return (
    <div className="page-loading">
      <div className="page-loading-text">{t('common.loading')}</div>
    </div>
  );
};

const AppOverlays = ({
  updateAvailable,
  onApplyUpdate,
  inAppNotification,
  onDismissNotification,
  onOpenNotification
}) => {
  const { t } = useI18n();
  return (
    <>
      {updateAvailable && (
        <div className="pwa-update-banner" role="status">
          <span>{t('pwa.updateAvailable')}</span>
          <button type="button" className="pwa-update-btn" onClick={onApplyUpdate}>
            {t('pwa.update')}
          </button>
        </div>
      )}
      {inAppNotification && (
        <div className="in-app-notification" role="status">
          <div className="in-app-notification-title">{inAppNotification.title}</div>
          <div className="in-app-notification-body">{inAppNotification.body}</div>
          <div className="in-app-notification-actions">
            <button type="button" className="btn-details-secondary" onClick={onDismissNotification}>
              {t('common.close')}
            </button>
            <button type="button" className="btn-details-primary" onClick={onOpenNotification}>
              {t('common.view')}
            </button>
          </div>
        </div>
      )}
    </>
  );
};

const App = () => {
  const [currentUser, setCurrentUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [screen, setScreen] = useState('login');
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [inAppNotification, setInAppNotification] = useState(null);

  useEffect(() => {
    // onIdTokenChanged se dispara al iniciar sesión, al cerrarla Y cuando
    // Firebase renueva el token en background. Así el localStorage siempre
    // tiene un token vigente antes de cualquier fetch.
    const unsubscribe = onIdTokenChanged(auth, async (firebaseUser) => {
      try {
        if (firebaseUser) {
          const freshToken = await firebaseUser.getIdToken();
          localStorage.setItem('token', freshToken);

          let user = {
            id: firebaseUser.uid,
            username: firebaseUser.displayName || usernameFromEmail(firebaseUser.email),
            email: firebaseUser.email,
            photoURL: firebaseUser.photoURL,
            authMethod: 'firebase',
            emailVerified: Boolean(firebaseUser.emailVerified)
          };

          // El username canónico vive en MySQL; Firebase puede tener un
          // displayName viejo si el usuario lo cambió desde el perfil.
          // Con el email sin verificar no consultamos la DB: el registro
          // sincroniza el username explícitamente y la verificación se
          // exige antes de entrar al dashboard.
          if (firebaseUser.emailVerified) {
            try {
              const me = await authAPI.me();
              if (me?.username) {
                user = {
                  ...user,
                  username: me.username,
                  dbId: me.id,
                  avatarUrl: me.avatarUrl || null,
                  accentColor: me.accentColor || null,
                  language: me.language || null,
                  hasPassword: me.hasPassword === true
                };
              }
            } catch (profileError) {
              console.error('No se pudo obtener el perfil del backend:', profileError.message);
            }
          }

          localStorage.setItem('user', JSON.stringify(user));
          setCurrentUser(user);
        } else {
          localStorage.removeItem('token');
          localStorage.removeItem('user');
          clearNavStorage();
          clearNavUrl();
          setCurrentUser(null);
        }
      } catch (error) {
        console.error('Error verificando la sesión:', error);
        if (!firebaseUser) {
          localStorage.removeItem('token');
          localStorage.removeItem('user');
          setCurrentUser(null);
        }
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const handleUpdateAvailable = () => setUpdateAvailable(true);
    window.addEventListener('sw:update-available', handleUpdateAvailable);
    return () => window.removeEventListener('sw:update-available', handleUpdateAvailable);
  }, []);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    const handleServiceWorkerMessage = (event) => {
      if (event.data?.type === 'in-app-notification' && event.data.notification) {
        setInAppNotification(event.data.notification);
      }
    };

    navigator.serviceWorker.addEventListener('message', handleServiceWorkerMessage);
    return () => navigator.serviceWorker.removeEventListener('message', handleServiceWorkerMessage);
  }, []);

  useEffect(() => {
    const handleExpired = async () => {
      const { signOut } = await import('firebase/auth');
      await signOut(auth);
      setScreen('login');
    };

    window.addEventListener('auth:expired', handleExpired);
    return () => window.removeEventListener('auth:expired', handleExpired);
  }, []);

  const handleLogout = async () => {
    await unsubscribeFromPush();
    const { signOut } = await import('firebase/auth');
    await signOut(auth);
    clearNavStorage();
    clearNavUrl();
    setScreen('login');
  };

  const handleVerified = async () => {
    const firebaseUser = auth.currentUser;
    if (!firebaseUser) return;

    try {
      const freshToken = await firebaseUser.getIdToken(true);
      localStorage.setItem('token', freshToken);

      let user = {
        ...(currentUser || {}),
        id: firebaseUser.uid,
        username: firebaseUser.displayName || usernameFromEmail(firebaseUser.email),
        email: firebaseUser.email,
        photoURL: firebaseUser.photoURL,
        authMethod: 'firebase',
        emailVerified: true
      };

      try {
        const me = await authAPI.me();
        if (me?.username) {
          user = {
            ...user,
            username: me.username,
            dbId: me.id,
            language: me.language || user.language || null,
            hasPassword: me.hasPassword === true
          };
        }
      } catch (profileError) {
        console.error('No se pudo obtener el perfil tras verificar:', profileError.message);
      }

      localStorage.setItem('user', JSON.stringify(user));
      setCurrentUser(user);
    } catch (error) {
      console.error('Error al confirmar la verificación:', error);
    }
  };

  const handleUserUpdated = (updatedUser) => {
    setCurrentUser(updatedUser);
    localStorage.setItem('user', JSON.stringify(updatedUser));
  };

  let content;

  if (!authReady) {
    content = <LoadingScreen />;
  } else if (!currentUser) {
    if (screen === 'register') {
      content = (
        <Register
          onRegister={(user) => setCurrentUser(user)}
          onSwitchToLogin={() => setScreen('login')}
        />
      );
    } else if (screen === 'forgot') {
      content = <ForgotPassword onBack={() => setScreen('login')} />;
    } else {
      content = (
        <Login
          onLogin={(user) => setCurrentUser(user)}
          onSwitchToRegister={() => setScreen('register')}
          onForgotPassword={() => setScreen('forgot')}
        />
      );
    }
  } else if (currentUser.authMethod === 'firebase' && currentUser.emailVerified === false) {
    content = (
      <VerifyEmail
        user={currentUser}
        onVerified={handleVerified}
        onLogout={handleLogout}
      />
    );
  } else {
    content = (
      <Dashboard
        user={currentUser}
        onLogout={handleLogout}
        onUserUpdated={handleUserUpdated}
      />
    );
  }

  const handleOpenInAppNotification = () => {
    const rawUrl = inAppNotification?.url;
    setInAppNotification(null);
    if (!rawUrl) return;

    try {
      const url = new URL(rawUrl, window.location.origin);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

      if (url.origin === window.location.origin) {
        window.location.assign(url.href);
      } else {
        window.open(url.href, '_blank', 'noopener,noreferrer');
      }
    } catch {
      // URL inválida: ignorar
    }
  };

  return (
    <I18nProvider
      initialLanguage={currentUser?.language || undefined}
      persistLanguage={profileAPI.updateLanguage}
    >
      {content}
      <AppOverlays
        updateAvailable={updateAvailable}
        inAppNotification={inAppNotification}
        onDismissNotification={() => setInAppNotification(null)}
        onOpenNotification={handleOpenInAppNotification}
        onApplyUpdate={() => {
          setUpdateAvailable(false);
          window.dispatchEvent(new CustomEvent('sw:apply-update'));
        }}
      />
    </I18nProvider>
  );
};

export default App;