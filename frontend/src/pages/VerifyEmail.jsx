import React, { useState } from 'react';
import { sendEmailVerification } from 'firebase/auth';
import { MailCheck, RefreshCw, LogOut } from 'lucide-react';
import { auth } from '../config/firebase';
import ThemeToggle from '../components/ThemeToggle';

const VerifyEmail = ({ user, onVerified, onLogout }) => {
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);

  const handleResend = async () => {
    if (!auth.currentUser) {
      setError('No hay una sesión activa. Iniciá sesión nuevamente.');
      return;
    }

    setSending(true);
    setError('');
    setMessage('');

    try {
      await sendEmailVerification(auth.currentUser);
      setMessage('Te enviamos un nuevo email de verificación. Revisá también la carpeta de spam.');
    } catch (err) {
      const firebaseMessages = {
        'auth/too-many-requests': 'Demasiados intentos. Esperá unos minutos antes de reenviar.',
        'auth/network-request-failed': 'Error de conexión. Verificá tu internet.'
      };
      setError(firebaseMessages[err.code] || err.message || 'No se pudo enviar el email de verificación');
    } finally {
      setSending(false);
    }
  };

  const handleCheck = async () => {
    if (!auth.currentUser) return;

    setChecking(true);
    setError('');
    setMessage('');

    try {
      await auth.currentUser.reload();
      if (auth.currentUser.emailVerified) {
        await auth.currentUser.getIdToken(true);
        await onVerified();
      } else {
        setError('Todavía no verificaste tu email. Abrí el link del correo y volvé a intentar.');
      }
    } catch (err) {
      setError(err.message || 'No se pudo comprobar la verificación');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="auth-shell">
      <ThemeToggle className="auth-theme-toggle" />
      <div className="auth-card">
        <div className="auth-header">
          <div className="auth-eyebrow">Anime Tracker</div>
          <h1 className="auth-title">
            <MailCheck size={24} style={{ verticalAlign: 'middle', marginRight: '0.4rem' }} />
            Verificá tu email
          </h1>
          <p className="auth-subtitle">
            Te enviamos un link a <strong>{user?.email}</strong>. Confirmalo para activar tu cuenta.
          </p>
        </div>

        <div className="auth-form">
          {error && <div className="form-error" role="alert">{error}</div>}
          {message && (
            <div
              role="status"
              style={{
                background: 'var(--success-bg)', border: '1px solid var(--success-border)',
                color: 'var(--success-text)', padding: '0.75rem', borderRadius: '0.5rem',
                fontSize: '0.85rem', marginBottom: '1rem'
              }}
            >
              {message}
            </div>
          )}

          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', lineHeight: 1.62, marginBottom: '1rem' }}>
            Si tenías una cuenta anterior en Anime Tracker con este mismo email,
            verificarlo la vincula automáticamente. También podés entrar con Google
            usando ese email. ¿No recibiste el correo? Revisá spam o reenvialo.
          </p>

          <button
            type="button"
            onClick={handleCheck}
            disabled={checking || sending}
            className="btn btn-primary auth-submit"
          >
            {checking ? 'Comprobando...' : 'Ya verifiqué mi email'}
          </button>

          <button
            type="button"
            onClick={handleResend}
            disabled={sending || checking}
            className="btn btn-outline auth-submit"
            style={{ marginTop: '0.75rem' }}
          >
            <RefreshCw size={16} style={{ verticalAlign: 'middle', marginRight: '0.4rem' }} />
            {sending ? 'Enviando...' : 'Reenviar email de verificación'}
          </button>

          <button
            type="button"
            onClick={onLogout}
            disabled={checking || sending}
            className="btn btn-ghost auth-submit"
            style={{ marginTop: '0.75rem' }}
          >
            <LogOut size={16} style={{ verticalAlign: 'middle', marginRight: '0.4rem' }} />
            Cerrar sesión
          </button>
        </div>
      </div>
    </div>
  );
};

export default VerifyEmail;
