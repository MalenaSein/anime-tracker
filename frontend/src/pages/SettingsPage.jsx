import React, { useEffect, useState } from 'react';
import {
  ArrowLeft, Bell, CalendarDays, ChevronRight, Clapperboard, Crown, Eye, EyeOff,
  FileText, Loader2, Mail, MessageCircle, MessageSquare, Moon, Save, Sun, Trash2,
  UserPlus, X
} from 'lucide-react';
import { authAPI, notificationAPI } from '../services/api';
import PremiumModal from '../components/PremiumModal';
import NotificationButton from '../components/NotificationButton';
import { useTheme } from '../hooks/useTheme';
import useModal from '../hooks/useModal';

const NOTIFICATION_OPTIONS = [
  {
    key: 'calendar_enabled',
    Icon: CalendarDays,
    title: 'Calendario y episodios',
    description: 'Avisos cuando llega la hora de un anime programado.'
  },
  {
    key: 'friend_requests_enabled',
    Icon: UserPlus,
    title: 'Solicitudes de amistad',
    description: 'Cuando te envían o aceptan una solicitud de amistad.'
  },
  {
    key: 'club_posts_enabled',
    Icon: FileText,
    title: 'Publicaciones de clubes',
    description: 'Cuando alguien publica en uno de tus clubes.'
  },
  {
    key: 'club_chat_enabled',
    Icon: MessageSquare,
    title: 'Chat grupal',
    description: 'Cuando llegan mensajes nuevos en tus clubes.'
  },
  {
    key: 'club_invites_enabled',
    Icon: Mail,
    title: 'Invitaciones a clubes',
    description: 'Cuando te invitan a unirte a un club.'
  },
  {
    key: 'direct_messages_enabled',
    Icon: MessageCircle,
    title: 'Mensajes privados',
    description: 'Cuando un amigo te escribe por chat privado.'
  },
  {
    key: 'watch_parties_enabled',
    Icon: Clapperboard,
    title: 'Ver en conjunto',
    description: 'Invitaciones y mensajes de sesiones para ver anime juntos.'
  }
];

const DEFAULT_NOTIFICATION_SETTINGS = {
  calendar_enabled: true,
  friend_requests_enabled: true,
  club_posts_enabled: true,
  club_chat_enabled: true,
  club_invites_enabled: true,
  direct_messages_enabled: true,
  watch_parties_enabled: true
};

const SettingsPage = ({ show, user, onClose, onAccountDeleted }) => {
  const [view, setView] = useState('menu');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [notificationSettings, setNotificationSettings] = useState(DEFAULT_NOTIFICATION_SETTINGS);
  const [notificationSettingsLoading, setNotificationSettingsLoading] = useState(false);
  const { theme, setTheme } = useTheme();

  useEffect(() => {
    if (!show || view !== 'notifications') return undefined;
    let cancelled = false;

    const loadSettings = async () => {
      setNotificationSettingsLoading(true);
      setError('');
      try {
        const data = await notificationAPI.getSettings();
        if (!cancelled) {
          setNotificationSettings({ ...DEFAULT_NOTIFICATION_SETTINGS, ...(data.settings || {}) });
        }
      } catch (err) {
        if (!cancelled) setError(err.message || 'No se pudieron cargar las preferencias');
      } finally {
        if (!cancelled) setNotificationSettingsLoading(false);
      }
    };

    loadSettings();
    return () => { cancelled = true; };
  }, [show, view]);

  const needsPassword = user?.hasPassword === true;

  const reset = () => {
    setView('menu');
    setPassword('');
    setShowPassword(false);
    setError('');
    setSuccess('');
    setLoading(false);
    setNotificationSettings(DEFAULT_NOTIFICATION_SETTINGS);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const containerRef = useModal(handleClose, { enabled: show });

  if (!show) return null;

  const goToMenu = () => {
    setView('menu');
    setError('');
    setSuccess('');
    setPassword('');
    setShowPassword(false);
  };

  const handleSaveNotifications = async (event) => {
    event.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      const data = await notificationAPI.updateSettings(notificationSettings);
      setNotificationSettings({ ...DEFAULT_NOTIFICATION_SETTINGS, ...(data.settings || {}) });
      setSuccess('Preferencias de notificaciones guardadas');
    } catch (err) {
      setError(err.message || 'No se pudieron guardar las preferencias');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteAccount = async (event) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      await authAPI.deleteAccount(password);
      onAccountDeleted();
    } catch (err) {
      setError(err.message || 'Error al conectar con el servidor');
    } finally {
      setLoading(false);
    }
  };

  const renderHeader = (title, onBack, danger = false) => (
    <div className="settings-head">
      <div className="settings-title-block">
        {onBack && (
          <button type="button" className="icon-btn" onClick={onBack} aria-label="Volver">
            <ArrowLeft size={19} />
          </button>
        )}
        <h2 className={`settings-title ${danger ? 'is-danger' : ''}`}>{title}</h2>
      </div>
      <button type="button" className="icon-btn" onClick={handleClose} aria-label="Cerrar configuración">
        <X size={20} />
      </button>
    </div>
  );

  return (
    <div className="settings-page-overlay" onClick={handleClose}>
      <div
        className="settings-page-card"
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-label="Configuración"
        onClick={(event) => event.stopPropagation()}
      >
        {view === 'menu' && (
          <>
            {renderHeader('Configuración')}
            <p className="settings-subtitle">Notificaciones, apariencia, planes y cuenta.</p>

            <div className="settings-list">
              <button
                type="button"
                className="settings-row"
                onClick={() => { setView('notifications'); setError(''); setSuccess(''); }}
              >
                <span className="settings-row-icon"><Bell size={18} /></span>
                <span className="settings-row-body">
                  <strong>Notificaciones</strong>
                  <small>Calendario, amigos, clubes, mensajes y push</small>
                </span>
                <ChevronRight size={17} aria-hidden="true" />
              </button>

              <button
                type="button"
                className="settings-row"
                onClick={() => { setView('appearance'); setError(''); setSuccess(''); }}
              >
                <span className="settings-row-icon">
                  {theme === 'dark' ? <Moon size={18} /> : <Sun size={18} />}
                </span>
                <span className="settings-row-body">
                  <strong>Apariencia</strong>
                  <small>Tema {theme === 'dark' ? 'oscuro' : 'claro'}</small>
                </span>
                <ChevronRight size={17} aria-hidden="true" />
              </button>

              <button
                type="button"
                className="settings-row"
                onClick={() => { setView('plans'); setError(''); setSuccess(''); }}
              >
                <span className="settings-row-icon"><Crown size={18} /></span>
                <span className="settings-row-body">
                  <strong>Planes</strong>
                  <small>Gratis, Premium y beneficios</small>
                </span>
                <ChevronRight size={17} aria-hidden="true" />
              </button>

              <button
                type="button"
                className="settings-row settings-row-danger"
                onClick={() => { setView('delete'); setError(''); setSuccess(''); }}
              >
                <span className="settings-row-icon"><Trash2 size={18} /></span>
                <span className="settings-row-body">
                  <strong>Eliminar cuenta</strong>
                  <small>Esta acción no se puede deshacer</small>
                </span>
                <ChevronRight size={17} aria-hidden="true" />
              </button>
            </div>
          </>
        )}

        {view === 'notifications' && (
          <>
            {renderHeader('Notificaciones', goToMenu)}
            {error && <div role="alert" className="form-error settings-alert">{error}</div>}
            {success && <div role="status" className="form-success settings-alert">{success}</div>}

            {notificationSettingsLoading ? (
              <div className="settings-loading">
                <Loader2 size={18} className="spin" /> Cargando preferencias...
              </div>
            ) : (
              <form onSubmit={handleSaveNotifications}>
                <div className="notif-settings-list">
                  {NOTIFICATION_OPTIONS.map(({ key, Icon, title, description }) => (
                    <label key={key} className="notif-setting-row">
                      <input
                        type="checkbox"
                        checked={notificationSettings[key] !== false}
                        onChange={(event) => setNotificationSettings((previous) => ({
                          ...previous,
                          [key]: event.target.checked
                        }))}
                      />
                      <span>
                        <span className="notif-setting-title"><Icon size={15} /> {title}</span>
                        <span className="notif-setting-desc">{description}</span>
                      </span>
                    </label>
                  ))}
                </div>

                <div className="notif-push-row">
                  <NotificationButton />
                </div>

                <p className="notif-settings-note">
                  Para recibir avisos con la app cerrada, activá las notificaciones push.
                </p>

                <button type="submit" disabled={loading} className="btn btn-primary settings-submit">
                  {loading ? <Loader2 size={16} className="spin" /> : <Save size={16} />}
                  {loading ? 'Guardando...' : 'Guardar preferencias'}
                </button>
              </form>
            )}
          </>
        )}

        {view === 'appearance' && (
          <>
            {renderHeader('Apariencia', goToMenu)}
            <p className="settings-subtitle">Elegí cómo se ve la app en este dispositivo.</p>

            <div className="settings-theme-options" role="group" aria-label="Tema">
              <button
                type="button"
                className={`settings-theme-option ${theme === 'light' ? 'is-active' : ''}`}
                onClick={() => setTheme('light')}
                aria-pressed={theme === 'light'}
              >
                <Sun size={20} />
                <span>
                  <strong>Claro</strong>
                  <small>Fondo claro y cálido</small>
                </span>
              </button>
              <button
                type="button"
                className={`settings-theme-option ${theme === 'dark' ? 'is-active' : ''}`}
                onClick={() => setTheme('dark')}
                aria-pressed={theme === 'dark'}
              >
                <Moon size={20} />
                <span>
                  <strong>Oscuro</strong>
                  <small>Ideal para la noche</small>
                </span>
              </button>
            </div>
          </>
        )}

        {view === 'plans' && (
          <PremiumModal onClose={goToMenu} />
        )}

        {view === 'delete' && (
          <>
            {renderHeader('Eliminar cuenta', goToMenu, true)}
            <div className="settings-warning">
              <strong>Atención:</strong> esta acción eliminará permanentemente tu cuenta
              {needsPassword ? '' : ' de Firebase'} y todos tus animes. No se puede deshacer.
            </div>

            {error && <div role="alert" className="form-error settings-alert">{error}</div>}

            <form onSubmit={handleDeleteAccount}>
              {needsPassword && (
                <div className="profile-field">
                  <label htmlFor="settings-delete-password">Ingresá tu contraseña para confirmar</label>
                  <div className="settings-password-wrap">
                    <input
                      id="settings-delete-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder="••••••••"
                      required
                      autoFocus
                    />
                    <button
                      type="button"
                      className="icon-btn settings-password-toggle"
                      onClick={() => setShowPassword((current) => !current)}
                      aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>
              )}

              {!needsPassword && (
                <p className="settings-delete-note">
                  Tu sesión ya está verificada. Al confirmar, se borrarán también tus datos de Firebase.
                </p>
              )}

              <button type="submit" disabled={loading} className="btn btn-danger settings-submit">
                {loading ? <Loader2 size={16} className="spin" /> : <Trash2 size={16} />}
                {loading ? 'Eliminando...' : 'Sí, eliminar mi cuenta'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};

export default SettingsPage;
