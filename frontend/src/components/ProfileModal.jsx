import React, { useEffect, useRef, useState } from 'react';
import { Trash2, Edit2, Eye, EyeOff, X, Sparkles, Trophy, Star, Save, Crown, Bell, CalendarDays, UserPlus, FileText, MessageSquare, Upload, Loader2, Sun, Moon, MessageCircle, Clapperboard } from 'lucide-react';
import { authAPI, profileAPI, animeAPI, notificationAPI } from '../services/api';
import PremiumModal from './PremiumModal';
import NotificationButton from './NotificationButton';
import { useTheme } from '../hooks/useTheme';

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
  direct_messages_enabled: true,
  watch_parties_enabled: true
};

const ProfileModal = ({ show, user, onClose, onUsernameChanged, onProfileUpdated, onAccountDeleted }) => {
  const [view, setView] = useState('menu'); // 'menu' | 'username' | 'delete' | 'profile' | 'notifications' | 'premium'
  const [newUsername, setNewUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [profileData, setProfileData] = useState(null);
  const [profileAnimes, setProfileAnimes] = useState([]);
  const [profileLoading, setProfileLoading] = useState(false);
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [accentColor, setAccentColor] = useState('#8e3a4b');
  const [favoriteAnimeId, setFavoriteAnimeId] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [notificationSettings, setNotificationSettings] = useState(DEFAULT_NOTIFICATION_SETTINGS);
  const [notificationSettingsLoading, setNotificationSettingsLoading] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const closeTimerRef = useRef(null);
  const fileInputRef = useRef(null);
  const { theme, setTheme } = useTheme();

  useEffect(() => () => window.clearTimeout(closeTimerRef.current), []);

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

  useEffect(() => {
    if (!show || view !== 'profile') return;
    let cancelled = false;

    const loadProfile = async () => {
      setProfileLoading(true);
      setError('');
      setSuccess('');
      try {
        const [data, animes] = await Promise.all([
          profileAPI.getMe(),
          animeAPI.getAll()
        ]);
        if (cancelled) return;
        const profile = data.profile || {};
        setProfileData(data);
        setProfileAnimes(Array.isArray(animes) ? animes : []);
        setBio(profile.bio || '');
        setAvatarUrl(profile.avatar_url || '');
        setAccentColor(profile.accent_color || '#8e3a4b');
        setFavoriteAnimeId(profile.favorite_anime_id ? String(profile.favorite_anime_id) : '');
        setIsPublic(profile.is_public === true);
      } catch (err) {
        if (!cancelled) setError(err.message || 'No se pudo cargar el perfil');
      } finally {
        if (!cancelled) setProfileLoading(false);
      }
    };

    loadProfile();
    return () => { cancelled = true; };
  }, [show, view]);

  if (!show) return null;

  const needsPassword = user?.hasPassword === true;

  const reset = () => {
    setView('menu');
    setNewUsername('');
    setPassword('');
    setShowPassword(false);
    setError('');
    setSuccess('');
    setProfileData(null);
    setProfileAnimes([]);
    setBio('');
    setAvatarUrl('');
    setAccentColor('#8e3a4b');
    setFavoriteAnimeId('');
    setIsPublic(false);
    setNotificationSettings(DEFAULT_NOTIFICATION_SETTINGS);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleChangeUsername = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await authAPI.changeUsername(newUsername);
      // No sobreescribir el token de Firebase con el JWT legacy que devuelve el backend.
      localStorage.setItem('user', JSON.stringify({ ...user, username: data.user.username }));
      setSuccess('¡Nombre de usuario actualizado!');
      onUsernameChanged({ ...user, username: data.user.username });
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = window.setTimeout(() => { reset(); onClose(); }, 1500);
    } catch (err) {
      setError(err.message || 'Error al conectar con el servidor');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteAccount = async (e) => {
    e.preventDefault();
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

  const handleSaveNotifications = async (e) => {
    e.preventDefault();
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

  const handleAvatarFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError('');
    setSuccess('');

    if (!/^image\/(png|jpe?g|webp)$/i.test(file.type)) {
      setError('Formato no soportado. Usá PNG, JPG o WebP.');
      return;
    }
    if (file.size > 1024 * 1024) {
      setError('La imagen no puede superar 1 MB.');
      return;
    }

    setUploadingAvatar(true);
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
        reader.readAsDataURL(file);
      });

      const data = await profileAPI.uploadAvatar(dataUrl);
      setProfileData(data);
      const newUrl = data.profile?.avatar_url || '';
      setAvatarUrl(newUrl);

      const updatedUser = { ...user, avatarUrl: newUrl };
      localStorage.setItem('user', JSON.stringify(updatedUser));
      if (onProfileUpdated) onProfileUpdated(updatedUser);
      else if (onUsernameChanged) onUsernameChanged(updatedUser);

      setSuccess('Avatar actualizado');
    } catch (err) {
      setError(err.message || 'No se pudo subir el avatar');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async (e) => {    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      const data = await profileAPI.updateMe({
        bio,
        avatar_url: avatarUrl.trim() || null,
        accent_color: accentColor,
        favorite_anime_id: favoriteAnimeId ? Number(favoriteAnimeId) : null,
        is_public: isPublic
      });
      setProfileData(data);
      setSuccess('Perfil actualizado');

      const updatedUser = {
        ...user,
        avatarUrl: data.profile?.avatar_url || null,
        accentColor: data.profile?.accent_color || '#8e3a4b'
      };
      localStorage.setItem('user', JSON.stringify(updatedUser));
      if (onProfileUpdated) {
        onProfileUpdated(updatedUser);
      } else if (onUsernameChanged) {
        onUsernameChanged(updatedUser);
      }
    } catch (err) {
      setError(err.message || 'No se pudo guardar el perfil');
    } finally {
      setLoading(false);
    }
  };

  const overlayStyle = {
    position: 'fixed', inset: 0, background: 'var(--bg)',
    zIndex: 1000, overflowY: 'auto', padding: '1rem'
  };
  const modalStyle = {
    background: 'var(--surface)', borderRadius: '1rem', border: '1px solid var(--border)',
    padding: '1.5rem', width: '100%', maxWidth: '42rem', margin: '0 auto',
    minHeight: 'calc(100vh - 2rem)', boxShadow: 'var(--shadow-md)'
  };
  const headerStyle = {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    marginBottom: '1.5rem'
  };
  const titleStyle = { color: 'var(--text-strong)', fontWeight: '700', fontSize: '1.25rem' };
  const closeBtn = {
    background: 'none', border: 'none', color: 'var(--text-muted)',
    cursor: 'pointer', padding: '0.25rem', display: 'flex'
  };
  const inputGroup = { display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1rem' };
  const label = { fontSize: '0.875rem', fontWeight: '600', color: 'var(--text)' };
  const input = {
    width: '100%', border: '1px solid var(--border)', borderRadius: '0.5rem',
    padding: '0.75rem 1rem', fontSize: '1rem', background: 'var(--sunken)',
    color: 'var(--text-strong)', boxSizing: 'border-box'
  };
  const inputWithIcon = { ...input, paddingRight: '3rem' };
  const eyeBtn = {
    position: 'absolute', right: '0.75rem', top: '50%', transform: 'translateY(-50%)',
    background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-subtle)',
    display: 'flex', alignItems: 'center'
  };
  const primaryBtn = {
    width: '100%', backgroundColor: loading ? 'var(--border-strong)' : 'var(--primary)',
    color: 'var(--on-primary)', padding: '0.75rem', borderRadius: '0.5rem',
    fontWeight: '600', border: 'none', cursor: loading ? 'not-allowed' : 'pointer',
    fontSize: '0.95rem', marginBottom: '0.75rem'
  };
  const dangerBtn = {
    width: '100%', backgroundColor: loading ? 'var(--border-strong)' : 'var(--danger)',
    color: 'var(--on-primary)', padding: '0.75rem', borderRadius: '0.5rem',
    fontWeight: '600', border: 'none', cursor: loading ? 'not-allowed' : 'pointer',
    fontSize: '0.95rem', marginBottom: '0.75rem'
  };
  const ghostBtn = {
    width: '100%', backgroundColor: 'transparent', color: 'var(--text-muted)',
    padding: '0.625rem', borderRadius: '0.5rem', fontWeight: '500',
    border: '1px solid var(--border)', cursor: 'pointer', fontSize: '0.875rem'
  };
  const menuBtnStyle = (danger = false) => ({
    width: '100%', display: 'flex', alignItems: 'center', gap: '0.75rem',
    padding: '1rem', background: 'var(--sunken)', border: '1px solid var(--border)',
    borderRadius: '0.75rem', cursor: 'pointer', color: danger ? 'var(--danger)' : 'var(--text)',
    fontSize: '0.95rem', fontWeight: '500', marginBottom: '0.75rem',
    transition: 'all 0.2s', textAlign: 'left'
  });
  const errorBox = {
    backgroundColor: 'var(--danger-bg)', border: '1px solid var(--danger-border)',
    color: 'var(--danger-text)', padding: '0.75rem', borderRadius: '0.5rem',
    fontSize: '0.875rem', marginBottom: '1rem'
  };
  const successBox = {
    backgroundColor: 'var(--success-bg)', border: '1px solid var(--success-border)',
    color: 'var(--success-text)', padding: '0.75rem', borderRadius: '0.5rem',
    fontSize: '0.875rem', marginBottom: '1rem', textAlign: 'center'
  };

  return (
    <div style={overlayStyle} onClick={handleClose}>
      <div style={modalStyle} onClick={(e) => e.stopPropagation()}>

        {/* MENÚ PRINCIPAL */}
        {view === 'menu' && (
          <>
            <div style={headerStyle}>
              <div>
                <div style={titleStyle}>Mi Perfil</div>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: '0.25rem' }}>
                  @{user.username}
                </div>
              </div>
              <button onClick={handleClose} style={closeBtn}><X size={20} /></button>
            </div>

            <button style={menuBtnStyle()} onClick={() => { setView('profile'); setError(''); setSuccess(''); }}>
              <Sparkles size={18} style={{ color: 'var(--primary)' }} />
              <div>
                <div>Perfil y progreso</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-subtle)' }}>Avatar, bio, favorito, nivel y logros</div>
              </div>
            </button>

            <button style={menuBtnStyle()} onClick={() => { setView('username'); setError(''); }}>
              <Edit2 size={18} style={{ color: 'var(--primary)' }} />
              <div>
                <div>Cambiar nombre de usuario</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-subtle)' }}>Actual: @{user.username}</div>
              </div>
            </button>

            <button style={menuBtnStyle()} onClick={() => { setView('notifications'); setError(''); setSuccess(''); }}>
              <Bell size={18} style={{ color: 'var(--primary)' }} />
              <div>
                <div>Notificaciones</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-subtle)' }}>Calendario, amigos, clubes y chat</div>
              </div>
            </button>

            <div style={{ ...menuBtnStyle(), cursor: 'default' }}>
              {theme === 'dark' ? <Moon size={18} style={{ color: 'var(--primary)' }} /> : <Sun size={18} style={{ color: 'var(--primary)' }} />}
              <div style={{ flex: 1 }}>
                <div>Tema</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-subtle)' }}>Apariencia clara u oscura</div>
              </div>
              <div className="theme-choice" role="group" aria-label="Tema">
                <button
                  type="button"
                  className={theme === 'light' ? 'is-active' : ''}
                  onClick={() => setTheme('light')}
                  aria-pressed={theme === 'light'}
                >
                  <Sun size={14} /> Claro
                </button>
                <button
                  type="button"
                  className={theme === 'dark' ? 'is-active' : ''}
                  onClick={() => setTheme('dark')}
                  aria-pressed={theme === 'dark'}
                >
                  <Moon size={14} /> Oscuro
                </button>
              </div>
            </div>

            <button style={menuBtnStyle()} onClick={() => { setView('premium'); setError(''); }}>
              <Crown size={18} style={{ color: 'var(--primary)' }} />
              <div>
                <div>Premium</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-subtle)' }}>Planes y beneficios</div>
              </div>
            </button>

            <button style={menuBtnStyle(true)} onClick={() => { setView('delete'); setError(''); }}>
              <Trash2 size={18} />
              <div>
                <div>Eliminar cuenta</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-subtle)' }}>Esta acción no se puede deshacer</div>
              </div>
            </button>
          </>
        )}

        {/* CAMBIAR USERNAME */}
        {view === 'username' && (
          <>
            <div style={headerStyle}>
              <div style={titleStyle}>Cambiar Usuario</div>
              <button onClick={() => { setView('menu'); setError(''); setSuccess(''); }} style={closeBtn}>
                <X size={20} />
              </button>
            </div>

            {error && <div style={errorBox}>{error}</div>}
            {success && <div style={successBox}>{success}</div>}

            <form onSubmit={handleChangeUsername}>
              <div style={inputGroup}>
                <label style={label}>Nuevo nombre de usuario</label>
                <input
                  type="text"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  style={input}
                  placeholder={user.username}
                  required
                  minLength={3}
                  autoFocus
                  onFocus={(e) => e.target.style.borderColor = 'var(--primary)'}
                  onBlur={(e) => e.target.style.borderColor = 'var(--border)'}
                />
              </div>

              <button type="submit" disabled={loading} style={primaryBtn}>
                {loading ? 'Guardando...' : 'Guardar cambio'}
              </button>
              <button type="button" onClick={() => { setView('menu'); setError(''); }} style={ghostBtn}>
                Cancelar
              </button>
            </form>
          </>
        )}

        {/* PERFIL Y PROGRESO */}
        {view === 'profile' && (
          <>
            <div style={headerStyle}>
              <div style={titleStyle}>Perfil y progreso</div>
              <button onClick={() => { setView('menu'); setError(''); setSuccess(''); }} style={closeBtn}>
                <X size={20} />
              </button>
            </div>

            {error && <div style={errorBox}>{error}</div>}
            {success && <div style={successBox}>{success}</div>}

            {profileLoading && !profileData ? (
              <div style={{ color: 'var(--text-subtle)', fontSize: '0.9rem' }}>Cargando perfil...</div>
            ) : profileData && (
              <>
                <div style={{
                  background: 'var(--sunken)', border: '1px solid var(--border)',
                  borderRadius: '0.75rem', padding: '0.85rem', marginBottom: '1rem'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                    <strong style={{ color: 'var(--text-strong)' }}>Nivel {profileData.progress?.level || 1}</strong>
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-subtle)' }}>
                      {profileData.progress?.totalXp || 0} XP
                    </span>
                  </div>
                  <div style={{ height: '8px', background: 'var(--border)', borderRadius: '999px', overflow: 'hidden' }}>
                    <div style={{
                      height: '100%',
                      width: `${Math.min(100, ((profileData.progress?.xpIntoLevel || 0) / (profileData.progress?.xpForNextLevel || 100)) * 100)}%`,
                      background: accentColor || 'var(--primary)'
                    }} />
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-subtle)', marginTop: '0.35rem' }}>
                    {profileData.progress?.xpIntoLevel || 0} / {profileData.progress?.xpForNextLevel || 100} XP para el siguiente nivel
                  </div>
                </div>

                <div style={{
                  display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.4rem 0.75rem',
                  marginBottom: '1rem', fontSize: '0.78rem', color: 'var(--text-muted)'
                }}>
                  <span>Episodios: <strong style={{ color: 'var(--text-strong)' }}>{profileData.progress?.episodesWatched || 0}</strong></span>
                  <span>Completados: <strong style={{ color: 'var(--text-strong)' }}>{profileData.progress?.animesCompleted || 0}</strong></span>
                  <span>Racha actual: <strong style={{ color: 'var(--text-strong)' }}>{profileData.progress?.currentStreak || 0}</strong></span>
                  <span>Racha máxima: <strong style={{ color: 'var(--text-strong)' }}>{profileData.progress?.longestStreak || 0}</strong></span>
                </div>

                <form onSubmit={handleSaveProfile}>
                  <div style={inputGroup}>
                    <label style={label}>Avatar (URL https o subida)</label>
                    <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
                      <div style={{
                        width: '48px', height: '48px', borderRadius: '999px', overflow: 'hidden',
                        border: '1px solid var(--border)', background: 'var(--sunken)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                      }}>
                        {avatarUrl ? (
                          <img
                            src={avatarUrl}
                            alt="Avatar"
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            onError={(event) => { event.currentTarget.style.display = 'none'; }}
                          />
                        ) : (
                          <span style={{ color: 'var(--text-subtle)', fontSize: '0.7rem' }}>Sin foto</span>
                        )}
                      </div>
                      <input
                        type="url"
                        value={avatarUrl}
                        onChange={(e) => setAvatarUrl(e.target.value)}
                        style={input}
                        placeholder="https://..."
                      />
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleAvatarFile}
                      style={{ display: 'none' }}
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploadingAvatar}
                      style={{
                        ...ghostBtn,
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem',
                        marginTop: '0.4rem', marginBottom: 0
                      }}
                    >
                      {uploadingAvatar ? <Loader2 size={15} /> : <Upload size={15} />}
                      {uploadingAvatar ? 'Subiendo...' : 'Subir imagen'}
                    </button>
                  </div>

                  <div style={inputGroup}>
                    <label style={label}>Bio ({bio.length}/160)</label>
                    <textarea
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      style={{ ...input, minHeight: '4rem', resize: 'vertical' }}
                      maxLength={160}
                      placeholder="Contá algo sobre vos o tu anime favorito"
                    />
                  </div>

                  <div style={{ ...inputGroup, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <label style={label} htmlFor="profile-accent">Color de acento</label>
                    <input
                      id="profile-accent"
                      type="color"
                      value={accentColor}
                      onChange={(e) => setAccentColor(e.target.value)}
                      style={{ width: '52px', height: '32px', border: 'none', background: 'transparent', cursor: 'pointer' }}
                    />
                  </div>

                  <div style={inputGroup}>
                    <label style={label}>Anime favorito</label>
                    <select
                      value={favoriteAnimeId}
                      onChange={(e) => setFavoriteAnimeId(e.target.value)}
                      style={input}
                    >
                      <option value="">Sin favorito</option>
                      {profileAnimes.map((anime) => (
                        <option key={anime.id} value={anime.id}>{anime.nombre}</option>
                      ))}
                    </select>
                  </div>

                  <label style={{
                    display: 'flex', alignItems: 'flex-start', gap: '0.6rem',
                    marginBottom: '1rem', fontSize: '0.85rem', color: 'var(--text)', cursor: 'pointer'
                  }}>
                    <input
                      type="checkbox"
                      checked={isPublic}
                      onChange={(e) => setIsPublic(e.target.checked)}
                      style={{ marginTop: '0.15rem' }}
                    />
                    <span>
                      Perfil público
                      <span style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-subtle)' }}>
                        Si está desactivado, otros usuarios no pueden ver tu perfil por @{user.username}.
                      </span>
                    </span>
                  </label>

                  <button type="submit" disabled={loading} style={primaryBtn}>
                    <Save size={15} style={{ verticalAlign: 'middle', marginRight: '0.35rem' }} />
                    {loading ? 'Guardando...' : 'Guardar perfil'}
                  </button>
                  <button type="button" onClick={() => { setView('menu'); setError(''); setSuccess(''); }} style={ghostBtn}>
                    Volver
                  </button>
                </form>

                <div style={{ marginTop: '1.25rem' }}>
                  <h4 style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', margin: '0 0 0.5rem', color: 'var(--text-strong)', fontSize: '0.95rem' }}>
                    <Trophy size={16} /> Logros
                  </h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    {(profileData.achievements || []).map((achievement) => (
                      <div
                        key={achievement.code}
                        style={{
                          display: 'flex', alignItems: 'center', gap: '0.55rem',
                          padding: '0.5rem 0.6rem', borderRadius: '0.5rem',
                          border: '1px solid var(--border)',
                          background: achievement.unlocked ? 'var(--success-bg)' : 'var(--sunken)',
                          opacity: achievement.unlocked ? 1 : 0.65
                        }}
                      >
                        <Star
                          size={16}
                          style={{ color: achievement.unlocked ? 'var(--star)' : 'var(--text-subtle)', flexShrink: 0 }}
                          fill={achievement.unlocked ? 'var(--star)' : 'none'}
                        />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-strong)' }}>
                            {achievement.nombre}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-subtle)' }}>
                            {achievement.descripcion}
                          </div>
                        </div>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-subtle)', whiteSpace: 'nowrap' }}>
                          +{achievement.xp_reward} XP
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </>
        )}

        {/* NOTIFICACIONES */}
        {view === 'notifications' && (
          <>
            <div style={headerStyle}>
              <div style={titleStyle}>Notificaciones</div>
              <button onClick={() => { setView('menu'); setError(''); setSuccess(''); }} style={closeBtn} aria-label="Volver">
                <X size={20} />
              </button>
            </div>

            {error && <div style={errorBox}>{error}</div>}
            {success && <div style={successBox}>{success}</div>}

            {notificationSettingsLoading ? (
              <div style={{ color: 'var(--text-subtle)', fontSize: '0.9rem' }}>Cargando preferencias...</div>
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

                <button type="submit" disabled={loading} style={primaryBtn}>
                  <Save size={15} style={{ verticalAlign: 'middle', marginRight: '0.35rem' }} />
                  {loading ? 'Guardando...' : 'Guardar preferencias'}
                </button>
                <button type="button" onClick={() => { setView('menu'); setError(''); setSuccess(''); }} style={ghostBtn}>
                  Volver
                </button>
              </form>
            )}
          </>
        )}

        {/* PREMIUM */}
        {view === 'premium' && (
          <PremiumModal onClose={() => setView('menu')} />
        )}

        {/* ELIMINAR CUENTA */}
        {view === 'delete' && (
          <>
            <div style={headerStyle}>
              <div style={{ ...titleStyle, color: 'var(--danger)' }}>Eliminar Cuenta</div>
              <button onClick={() => { setView('menu'); setError(''); }} style={closeBtn}>
                <X size={20} />
              </button>
            </div>

            <div style={{
              background: 'var(--danger-bg)', border: '1px solid var(--danger-bg)', borderRadius: '0.5rem',
              padding: '0.75rem', marginBottom: '1rem', color: 'var(--danger-text)', fontSize: '0.875rem',
              lineHeight: '1.5'
            }}>
              ⚠️ <strong>Atención:</strong> Esta acción eliminará permanentemente tu cuenta
              {needsPassword ? '' : ' de Firebase'} y todos tus animes. No se puede deshacer.
            </div>

            {error && <div style={errorBox}>{error}</div>}

            <form onSubmit={handleDeleteAccount}>
              {needsPassword && (
                <div style={inputGroup}>
                  <label style={label}>Ingresá tu contraseña para confirmar</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      style={inputWithIcon}
                      placeholder="••••••••"
                      required
                      autoFocus
                      onFocus={(e) => e.target.style.borderColor = 'var(--danger)'}
                      onBlur={(e) => e.target.style.borderColor = 'var(--border)'}
                    />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} style={eyeBtn} tabIndex={-1}>
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>
              )}

              {!needsPassword && (
                <div style={{ ...inputGroup, color: 'var(--text-muted)', fontSize: '0.85rem', lineHeight: '1.5' }}>
                  Tu sesión ya está verificada. Al confirmar, se borrarán también tus datos de Firebase.
                </div>
              )}

              <button type="submit" disabled={loading} style={dangerBtn}>
                {loading ? 'Eliminando...' : '🗑️ Sí, eliminar mi cuenta'}
              </button>
              <button type="button" onClick={() => { setView('menu'); setError(''); setPassword(''); }} style={ghostBtn}>
                Cancelar
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};

export default ProfileModal;