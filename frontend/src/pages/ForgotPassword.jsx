import React, { useState } from 'react';
import { MailCheck } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import ThemeToggle from '../components/ThemeToggle';

const ForgotPassword = ({ onBack }) => {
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
      setError('Error al enviar el email. Intentá nuevamente.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-shell">
      <ThemeToggle className="auth-theme-toggle" />
      <div className="auth-card">
        <div className="auth-header">
          <div className="auth-eyebrow">Anime Tracker</div>
          <h1 className="auth-title">Recuperar acceso</h1>
          {!sent && (
            <p className="auth-subtitle">
              Ingresá tu email y te enviamos un link para restablecer tu contraseña.
            </p>
          )}
        </div>

        {!sent ? (
          <form onSubmit={handleSubmit} className="auth-form">
            {error && <div className="form-error" role="alert">{error}</div>}

            <div className="field">
              <label htmlFor="forgot-email" className="field-label">Email</label>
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
              {loading ? 'Enviando...' : 'Enviar link de recuperación'}
            </button>

            <button type="button" onClick={onBack} className="btn btn-ghost auth-back-btn">
              ← Volver al login
            </button>
          </form>
        ) : (
          <>
            <div className="auth-success-box">
              <div className="auth-success-icon"><MailCheck size={32} /></div>
              <p className="auth-success-title">¡Email enviado!</p>
              <p className="auth-success-text">
                Revisá tu bandeja de entrada en <strong>{email}</strong> y seguí el link para crear una nueva contraseña.
              </p>
            </div>

            <button type="button" onClick={onBack} className="btn btn-ghost auth-back-btn">
              ← Volver al login
            </button>

            <p className="auth-hint">
              ¿No llegó el email? Revisá la carpeta de spam o{' '}
              <button onClick={() => setSent(false)} className="link-btn">
                intentá nuevamente
              </button>
            </p>
          </>
        )}
      </div>
    </div>
  );
};

export default ForgotPassword;
