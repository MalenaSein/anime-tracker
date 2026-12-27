import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import ThemeToggle from '../components/ThemeToggle';
import { usernameFromEmail } from '../utils/user';

const Login = ({ onLogin, onSwitchToRegister, onForgotPassword }) => {
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const { login, loginWithGoogle } = useAuth();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const result = await login(formData.email, formData.password);
      if (result.success) {
        onLogin({
          id: result.user.uid,
          authMethod: 'firebase',
          username: result.user.displayName || usernameFromEmail(result.user.email),
          email: result.user.email,
          emailVerified: Boolean(result.user.emailVerified)
        });
      } else {
        setError(result.error);
      }
    } catch {
      setError('Error al conectar con el servidor');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setLoadingGoogle(true);
    try {
      const result = await loginWithGoogle();
      if (result.success) {
        onLogin({
          id: result.user.uid,
          authMethod: 'firebase',
          username: result.user.displayName || usernameFromEmail(result.user.email),
          email: result.user.email,
          emailVerified: Boolean(result.user.emailVerified),
          photoURL: result.user.photoURL
        });
      } else if (!result.cancelled) {
        setError(result.error);
      }
    } catch {
      setError('Error al iniciar sesión con Google');
    } finally {
      setLoadingGoogle(false);
    }
  };

  return (
    <div className="auth-shell">
      <ThemeToggle className="auth-theme-toggle" />
      <div className="auth-card">
        <div className="auth-header">
          <div className="auth-eyebrow">Anime Tracker</div>
          <h1 className="auth-title">Iniciar sesión</h1>
          <p className="auth-subtitle">Ingresá para continuar con tu colección</p>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          {error && <div className="form-error" role="alert">{error}</div>}

          <div className="field">
            <label htmlFor="login-email" className="field-label">Email</label>
            <input
              id="login-email"
              type="email"
              className="input-field"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              placeholder="tu@email.com"
              autoComplete="email"
              required
            />
          </div>

          <div className="field">
            <label htmlFor="login-password" className="field-label">Contraseña</label>
            <div className="input-wrapper">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                className="input-field input-with-icon"
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                placeholder="••••••••"
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="eye-btn"
                tabIndex={-1}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <div className="auth-forgot">
            <button type="button" onClick={onForgotPassword} className="link-btn">
              ¿Olvidaste tu contraseña?
            </button>
          </div>

          <button type="submit" disabled={loading} className="btn btn-primary auth-submit">
            {loading ? 'Iniciando sesión...' : 'Iniciar sesión'}
          </button>
        </form>

        <div className="auth-divider">
          <span>o continuá con</span>
        </div>

        <button
          type="button"
          onClick={handleGoogle}
          disabled={loadingGoogle}
          className="btn-google"
        >
          <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
            <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
          </svg>
          {loadingGoogle ? 'Conectando...' : 'Continuar con Google'}
        </button>

        <div className="auth-footer">
          ¿No tenés cuenta?{' '}
          <button onClick={onSwitchToRegister} className="link-btn">
            Registrate aquí
          </button>
        </div>

        <div className="auth-legal" style={{ marginTop: '1rem', textAlign: 'center', fontSize: '0.75rem' }}>
          <a href={`${process.env.PUBLIC_URL || ''}/terms.html`}>Términos</a>
          {' · '}
          <a href={`${process.env.PUBLIC_URL || ''}/privacy.html`}>Privacidad</a>
        </div>
      </div>
    </div>
  );
};

export default Login;
