import React, { useEffect, useState } from 'react';
import {
  ArrowLeft, Bell, CalendarDays, ChevronRight, Clapperboard, Crown, Eye, EyeOff,
  FileText, Languages, Loader2, Mail, MessageCircle, MessageSquare, Moon, Save, Sun, Trash2,
  UserPlus, X
} from 'lucide-react';
import { authAPI, notificationAPI } from '../services/api';
import PremiumModal from '../components/PremiumModal';
import NotificationButton from '../components/NotificationButton';
import { useTheme } from '../hooks/useTheme';
import { useI18n, SUPPORTED_LANGUAGES } from '../i18n';
import useModal from '../hooks/useModal';

const NOTIFICATION_OPTIONS = [
  {
    key: 'calendar_enabled',
    Icon: CalendarDays,
    titleKey: 'settings.notifications.options.calendar.title',
    descKey: 'settings.notifications.options.calendar.description'
  },
  {
    key: 'friend_requests_enabled',
    Icon: UserPlus,
    titleKey: 'settings.notifications.options.friendRequests.title',
    descKey: 'settings.notifications.options.friendRequests.description'
  },
  {
    key: 'club_posts_enabled',
    Icon: FileText,
    titleKey: 'settings.notifications.options.clubPosts.title',
    descKey: 'settings.notifications.options.clubPosts.description'
  },
  {
    key: 'club_chat_enabled',
    Icon: MessageSquare,
    titleKey: 'settings.notifications.options.clubChat.title',
    descKey: 'settings.notifications.options.clubChat.description'
  },
  {
    key: 'club_invites_enabled',
    Icon: Mail,
    titleKey: 'settings.notifications.options.clubInvites.title',
    descKey: 'settings.notifications.options.clubInvites.description'
  },
  {
    key: 'direct_messages_enabled',
    Icon: MessageCircle,
    titleKey: 'settings.notifications.options.directMessages.title',
    descKey: 'settings.notifications.options.directMessages.description'
  },
  {
    key: 'watch_parties_enabled',
    Icon: Clapperboard,
    titleKey: 'settings.notifications.options.watchParties.title',
    descKey: 'settings.notifications.options.watchParties.description'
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
  const { t, language, setLanguage } = useI18n();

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
        if (!cancelled) setError(err.message || t('settings.notifications.loadError'));
      } finally {
        if (!cancelled) setNotificationSettingsLoading(false);
      }
    };

    loadSettings();
    return () => { cancelled = true; };
  }, [show, view, t]);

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
      setSuccess(t('settings.notifications.saved'));
    } catch (err) {
      setError(err.message || t('settings.notifications.saveError'));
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
      setError(err.message || t('settings.delete.connectionError'));
    } finally {
      setLoading(false);
    }
  };

  const renderHeader = (title, onBack, danger = false) => (
    <div className="settings-head">
      <div className="settings-title-block">
        {onBack && (
          <button type="button" className="icon-btn" onClick={onBack} aria-label={t('common.back')}>
            <ArrowLeft size={19} />
          </button>
        )}
        <h2 className={`settings-title ${danger ? 'is-danger' : ''}`}>{title}</h2>
      </div>
      <button type="button" className="icon-btn" onClick={handleClose} aria-label={t('settings.closeLabel')}>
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
        aria-label={t('settings.title')}
        onClick={(event) => event.stopPropagation()}
      >
        {view === 'menu' && (
          <>
            {renderHeader(t('settings.title'))}
            <p className="settings-subtitle">{t('settings.subtitle')}</p>

            <div className="settings-list">
              <button
                type="button"
                className="settings-row"
                onClick={() => { setView('notifications'); setError(''); setSuccess(''); }}
              >
                <span className="settings-row-icon"><Bell size={18} /></span>
                <span className="settings-row-body">
                  <strong>{t('settings.notifications.title')}</strong>
                  <small>{t('settings.notifications.summary')}</small>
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
                  <strong>{t('settings.appearance.title')}</strong>
                  <small>{t('settings.appearance.summary', { theme: theme === 'dark' ? t('settings.appearance.dark') : t('settings.appearance.light') })}</small>
                </span>
                <ChevronRight size={17} aria-hidden="true" />
              </button>

              <button
                type="button"
                className="settings-row"
                onClick={() => { setView('language'); setError(''); setSuccess(''); }}
              >
                <span className="settings-row-icon"><Languages size={18} /></span>
                <span className="settings-row-body">
                  <strong>{t('language.title')}</strong>
                  <small>{t('language.subtitle')}</small>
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
                  <strong>{t('settings.plans.title')}</strong>
                  <small>{t('settings.plans.summary')}</small>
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
                  <strong>{t('settings.delete.title')}</strong>
                  <small>{t('settings.delete.summary')}</small>
                </span>
                <ChevronRight size={17} aria-hidden="true" />
              </button>
            </div>
          </>
        )}

        {view === 'notifications' && (
          <>
            {renderHeader(t('settings.notifications.title'), goToMenu)}
            {error && <div role="alert" className="form-error settings-alert">{error}</div>}
            {success && <div role="status" className="form-success settings-alert">{success}</div>}

            {notificationSettingsLoading ? (
              <div className="settings-loading">
                <Loader2 size={18} className="spin" /> {t('settings.notifications.loadingPreferences')}
              </div>
            ) : (
              <form onSubmit={handleSaveNotifications}>
                <div className="notif-settings-list">
                  {NOTIFICATION_OPTIONS.map(({ key, Icon, titleKey, descKey }) => (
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
                        <span className="notif-setting-title"><Icon size={15} /> {t(titleKey)}</span>
                        <span className="notif-setting-desc">{t(descKey)}</span>
                      </span>
                    </label>
                  ))}
                </div>

                <div className="notif-push-row">
                  <NotificationButton />
                </div>

                <p className="notif-settings-note">
                  {t('settings.notifications.pushNote')}
                </p>

                <button type="submit" disabled={loading} className="btn btn-primary settings-submit">
                  {loading ? <Loader2 size={16} className="spin" /> : <Save size={16} />}
                  {loading ? t('common.saving') : t('settings.notifications.save')}
                </button>
              </form>
            )}
          </>
        )}

        {view === 'appearance' && (
          <>
            {renderHeader(t('settings.appearance.title'), goToMenu)}
            <p className="settings-subtitle">{t('settings.appearance.subtitle')}</p>

            <div className="settings-theme-options" role="group" aria-label={t('settings.appearance.groupLabel')}>
              <button
                type="button"
                className={`settings-theme-option ${theme === 'light' ? 'is-active' : ''}`}
                onClick={() => setTheme('light')}
                aria-pressed={theme === 'light'}
              >
                <Sun size={20} />
                <span>
                  <strong>{t('settings.appearance.optionLight')}</strong>
                  <small>{t('settings.appearance.optionLightDesc')}</small>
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
                  <strong>{t('settings.appearance.optionDark')}</strong>
                  <small>{t('settings.appearance.optionDarkDesc')}</small>
                </span>
              </button>
            </div>
          </>
        )}

        {view === 'language' && (
          <>
            {renderHeader(t('language.title'), goToMenu)}
            <p className="settings-subtitle">{t('language.subtitle')}</p>

            <div className="settings-theme-options" role="group" aria-label={t('language.label')}>
              {SUPPORTED_LANGUAGES.map((code) => (
                <button
                  key={code}
                  type="button"
                  className={`settings-theme-option ${language === code ? 'is-active' : ''}`}
                  onClick={() => setLanguage(code)}
                  aria-pressed={language === code}
                >
                  <Languages size={20} />
                  <span>
                    <strong>{t(`language.${code}`)}</strong>
                    <small>{t('language.description')}</small>
                  </span>
                </button>
              ))}
            </div>
          </>
        )}

        {view === 'plans' && (
          <PremiumModal onClose={goToMenu} />
        )}

        {view === 'delete' && (
          <>
            {renderHeader(t('settings.delete.title'), goToMenu, true)}
            <div className="settings-warning">
              <strong>{t('settings.delete.attention')}</strong>{' '}
              {t('settings.delete.warning', { firebase: needsPassword ? '' : t('settings.delete.warningFirebase') })}
            </div>

            {error && <div role="alert" className="form-error settings-alert">{error}</div>}

            <form onSubmit={handleDeleteAccount}>
              {needsPassword && (
                <div className="profile-field">
                  <label htmlFor="settings-delete-password">{t('settings.delete.passwordPrompt')}</label>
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
                      aria-label={showPassword ? t('common.hidePassword') : t('common.showPassword')}
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>
              )}

              {!needsPassword && (
                <p className="settings-delete-note">
                  {t('settings.delete.verifiedNote')}
                </p>
              )}

              <button type="submit" disabled={loading} className="btn btn-danger settings-submit">
                {loading ? <Loader2 size={16} className="spin" /> : <Trash2 size={16} />}
                {loading ? t('common.deleting') : t('settings.delete.submit')}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};

export default SettingsPage;
