import React, { useState } from 'react';
import { sendEmailVerification } from 'firebase/auth';
import { MailCheck, RefreshCw, LogOut } from 'lucide-react';
import { auth } from '../config/firebase';
import ThemeToggle from '../components/ThemeToggle';
import DesktopSideAd from '../components/DesktopSideAd';
import { useI18n } from '../i18n';

const VerifyEmail = ({ user, onVerified, onLogout }) => {
  const { t } = useI18n();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);

  const handleResend = async () => {
    if (!auth.currentUser) {
      setError(t('auth.verify.noSession'));
      return;
    }

    setSending(true);
    setError('');
    setMessage('');

    try {
      await sendEmailVerification(auth.currentUser);
      setMessage(t('auth.verify.sent'));
    } catch (err) {
      const firebaseMessages = {
        'auth/too-many-requests': t('auth.verify.tooMany'),
        'auth/network-request-failed': t('auth.verify.network')
      };
      setError(firebaseMessages[err.code] || err.message || t('auth.verify.sendError'));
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
        setError(t('auth.verify.notVerified'));
      }
    } catch (err) {
      setError(err.message || t('auth.verify.checkError'));
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="auth-shell">
      <ThemeToggle className="auth-theme-toggle" />
      <DesktopSideAd variant="auth" />
      <div className="auth-card">
        <div className="auth-header">
          <div className="auth-eyebrow">{t('app.name')}</div>
          <h1 className="auth-title">
            <MailCheck size={24} style={{ verticalAlign: 'middle', marginRight: '0.4rem' }} />
            {t('auth.verify.title')}
          </h1>
          <p className="auth-subtitle">
            {t('auth.verify.subtitle', { email: user?.email || '' })}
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
            {t('auth.verify.info')}
          </p>

          <button
            type="button"
            onClick={handleCheck}
            disabled={checking || sending}
            className="btn btn-primary auth-submit"
          >
            {checking ? t('auth.verify.checking') : t('auth.verify.check')}
          </button>

          <button
            type="button"
            onClick={handleResend}
            disabled={sending || checking}
            className="btn btn-outline auth-submit"
            style={{ marginTop: '0.75rem' }}
          >
            <RefreshCw size={16} style={{ verticalAlign: 'middle', marginRight: '0.4rem' }} />
            {sending ? t('auth.verify.resending') : t('auth.verify.resend')}
          </button>

          <button
            type="button"
            onClick={onLogout}
            disabled={checking || sending}
            className="btn btn-ghost auth-submit"
            style={{ marginTop: '0.75rem' }}
          >
            <LogOut size={16} style={{ verticalAlign: 'middle', marginRight: '0.4rem' }} />
            {t('auth.verify.logout')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default VerifyEmail;
