import React, { useState } from 'react';
import { MailCheck } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import ThemeToggle from '../components/ThemeToggle';
import DesktopSideAd from '../components/DesktopSideAd';
import { useI18n } from '../i18n';

const ForgotPassword = ({ onBack }) => {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const { resetPassword } = useAuth();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const result = await resetPassword(email);
      if (result.success) {
        setSent(true);
      } else {
        setError(result.error);
      }
    } catch {
      setError(t('auth.forgot.sendError'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-shell">
      <ThemeToggle className="auth-theme-toggle" />
      <DesktopSideAd variant="auth" />
      <div className="auth-card">
        <div className="auth-header">
          <div className="auth-eyebrow">{t('app.name')}</div>
          <h1 className="auth-title">{t('auth.forgot.title')}</h1>
          {!sent && (
            <p className="auth-subtitle">
              {t('auth.forgot.subtitle')}
            </p>
          )}
        </div>

        {!sent ? (
          <form onSubmit={handleSubmit} className="auth-form">
            {error && <div className="form-error" role="alert">{error}</div>}

            <div className="field">
              <label htmlFor="forgot-email" className="field-label">{t('common.email')}</label>
              <input
                id="forgot-email"
                type="email"
                className="input-field"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@email.com"
                autoComplete="email"
                required
              />
            </div>

            <button type="submit" disabled={loading} className="btn btn-primary auth-submit">
              {loading ? t('auth.forgot.submitting') : t('auth.forgot.submit')}
            </button>

            <button type="button" onClick={onBack} className="btn btn-ghost auth-back-btn">
              {t('auth.forgot.backToLogin')}
            </button>
          </form>
        ) : (
          <>
            <div className="auth-success-box">
              <div className="auth-success-icon"><MailCheck size={32} /></div>
              <p className="auth-success-title">{t('auth.forgot.sentTitle')}</p>
              <p className="auth-success-text">
                {t('auth.forgot.sentText', { email })}
              </p>
            </div>

            <button type="button" onClick={onBack} className="btn btn-ghost auth-back-btn">
              {t('auth.forgot.backToLogin')}
            </button>

            <p className="auth-hint">
              {t('auth.forgot.spamHint')}{' '}
              <button onClick={() => setSent(false)} className="link-btn">
                {t('auth.forgot.retry')}
              </button>
            </p>
          </>
        )}
      </div>
    </div>
  );
};

export default ForgotPassword;
