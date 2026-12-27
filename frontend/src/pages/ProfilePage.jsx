import React, { useEffect, useState } from 'react';
import {
  ArrowLeft, Camera, CheckCircle2, Flame, Image as ImageIcon, Loader2, LogOut, Pencil,
  PlayCircle, Settings, Star, TrendingUp, Trophy, User, Zap
} from 'lucide-react';
import { profileAPI } from '../services/api';
import ProfileEditModal from '../components/ProfileEditModal';
import ProfileImageEditor from '../components/ProfileImageEditor';

const ProfilePage = ({ user, onOpenSettings, onLogout, onProfileUpdated, onBack }) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [editOpen, setEditOpen] = useState(false);
  const [imageTarget, setImageTarget] = useState(null);
  const [brokenAvatar, setBrokenAvatar] = useState('');
  const [brokenBanner, setBrokenBanner] = useState('');

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const result = await profileAPI.getMe();
        if (!cancelled) setData(result);
      } catch (err) {
        if (!cancelled) setError(err.message || 'No se pudo cargar el perfil');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => { cancelled = true; };
  }, [reloadKey]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(''), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const profile = data?.profile || {};
  const progress = data?.progress || {};
  const achievements = data?.achievements || [];
  const accentColor = profile.accent_color || '#8e3a4b';
  const username = user?.username || 'usuario';

  const avatarUrl = profile.avatar_url || user?.avatarUrl || '';
  const bannerUrl = profile.banner_url || '';
  const showAvatar = Boolean(avatarUrl) && brokenAvatar !== avatarUrl;
  const showBanner = Boolean(bannerUrl) && brokenBanner !== bannerUrl;

  // Si cambia la URL de la imagen, damos otra oportunidad de carga: evitamos
  // que un error transitorio deje la foto/banner ocultos para siempre.
  useEffect(() => {
    setBrokenAvatar('');
  }, [avatarUrl]);

  useEffect(() => {
    setBrokenBanner('');
  }, [bannerUrl]);

  const totalXp = progress.totalXp || 0;
  const level = progress.level || 1;
  const xpIntoLevel = progress.xpIntoLevel || 0;
  const xpForNextLevel = progress.xpForNextLevel || 100;
  const xpPercent = Math.min(100, Math.round((xpIntoLevel / xpForNextLevel) * 100));
  const unlockedCount = achievements.filter((achievement) => achievement.unlocked).length;

  const handleImageSaved = (updated) => {
    const target = imageTarget;
    setData(updated);
    setImageTarget(null);
    setNotice(target === 'avatar' ? 'Foto de perfil actualizada' : 'Banner actualizado');

    if (target === 'avatar' && onProfileUpdated) {
      const updatedUser = {
        ...user,
        avatarUrl: updated.profile?.avatar_url || null
      };
      localStorage.setItem('user', JSON.stringify(updatedUser));
      onProfileUpdated(updatedUser);
    }
  };

  const handleEditSaved = (updated, updatedUser) => {
    setData(updated);
    setEditOpen(false);
    setNotice('Perfil actualizado');
    if (onProfileUpdated) onProfileUpdated(updatedUser);
  };

  const stats = [
    { label: 'Episodios', value: progress.episodesWatched || 0, Icon: PlayCircle },
    { label: 'Racha actual', value: progress.currentStreak || 0, Icon: Flame },
    { label: 'Completados', value: progress.animesCompleted || 0, Icon: CheckCircle2 },
    { label: 'Racha máxima', value: progress.longestStreak || 0, Icon: TrendingUp }
  ];

  return (
    <div className="profile-page" style={{ '--profile-accent': accentColor }}>
      <div className="profile-topbar">
        <div className="profile-topbar-lead">
          {onBack && (
            <button
              type="button"
              className="icon-btn profile-action-btn hide-below-768"
              onClick={onBack}
              aria-label="Volver"
              title="Volver al listado de animes"
            >
              <ArrowLeft size={19} />
            </button>
          )}
          <h2 className="profile-page-title">Perfil</h2>
        </div>
        <div className="profile-topbar-actions">
          <button
            type="button"
            className="icon-btn profile-action-btn"
            onClick={onOpenSettings}
            aria-label="Configuración"
            title="Configuración"
          >
            <Settings size={19} />
          </button>
          <button
            type="button"
            className="icon-btn profile-action-btn profile-logout-btn"
            onClick={onLogout}
            aria-label="Cerrar sesión"
            title="Cerrar sesión"
          >
            <LogOut size={19} />
          </button>
        </div>
      </div>

      {notice && (
        <div role="status" className="form-success profile-notice">{notice}</div>
      )}

      {loading && !data ? (
        <div className="profile-state">
          <Loader2 size={20} className="spin" /> Cargando perfil...
        </div>
      ) : error && !data ? (
        <div role="alert" className="form-error profile-state">
          <span>{error}</span>
          <button type="button" className="btn btn-ghost" onClick={() => setReloadKey((key) => key + 1)}>
            Reintentar
          </button>
        </div>
      ) : (
        <>
          <section className="profile-hero" aria-label="Perfil">
            {showBanner ? (
              <button
                type="button"
                className="profile-cover profile-cover-button"
                onClick={() => setImageTarget('banner')}
                aria-label="Editar banner"
              >
                <img
                  src={bannerUrl}
                  alt={`Banner de ${username}`}
                  onError={() => setBrokenBanner(bannerUrl)}
                />
                <span className="profile-image-hint"><Camera size={14} /> Cambiar banner</span>
              </button>
            ) : (
              <div className="profile-cover profile-cover-placeholder">
                <ImageIcon size={30} aria-hidden="true" />
              </div>
            )}

            <div className="profile-hero-body">
              {showAvatar ? (
                <button
                  type="button"
                  className="profile-avatar profile-avatar-button"
                  onClick={() => setImageTarget('avatar')}
                  aria-label="Editar foto de perfil"
                >
                  <img
                    src={avatarUrl}
                    alt={`Foto de perfil de ${username}`}
                    onError={() => setBrokenAvatar(avatarUrl)}
                  />
                  <span className="profile-avatar-hint"><Camera size={17} /></span>
                </button>
              ) : (
                <div className="profile-avatar profile-avatar-placeholder" aria-label="Sin foto de perfil">
                  <User size={40} aria-hidden="true" />
                </div>
              )}

              <div className="profile-identity">
                <div className="profile-name-row">
                  <h3 className="profile-username">@{username}</h3>
                  <button
                    type="button"
                    className="icon-btn profile-edit-btn"
                    onClick={() => setEditOpen(true)}
                    aria-label="Editar perfil"
                    title="Editar perfil"
                  >
                    <Pencil size={17} />
                  </button>
                </div>

                {profile.bio ? (
                  <p className="profile-bio">{profile.bio}</p>
                ) : (
                  <p className="profile-bio profile-bio-empty">Sin biografía. Tocá el lápiz para agregar una.</p>
                )}

                {profile.favorite_anime_nombre && (
                  <span className="profile-favorite">
                    <Star size={14} aria-hidden="true" /> Anime favorito: {profile.favorite_anime_nombre}
                  </span>
                )}
              </div>
            </div>
          </section>

          <section className="profile-section" aria-label="Poder y estadísticas">
            <h3 className="profile-section-title"><Zap size={17} /> Poder y estadísticas</h3>

            <div className="profile-power-card">
              <div className="profile-power-head">
                <div>
                  <span className="profile-stat-label">Poder</span>
                  <strong className="profile-power-value">{totalXp} XP</strong>
                </div>
                <div className="profile-level-box">
                  <span className="profile-stat-label">Nivel</span>
                  <strong className="profile-power-value">{level}</strong>
                </div>
              </div>

              <div
                className="profile-progress-track"
                role="progressbar"
                aria-label="Progreso de nivel"
                aria-valuemin={0}
                aria-valuemax={xpForNextLevel}
                aria-valuenow={xpIntoLevel}
              >
                <div className="profile-progress-fill" style={{ width: `${xpPercent}%` }} />
              </div>
              <div className="profile-progress-caption">
                {xpIntoLevel} / {xpForNextLevel} XP para el siguiente nivel
              </div>
            </div>

            <div className="profile-stats-grid">
              {stats.map(({ label, value, Icon }) => (
                <div key={label} className="profile-stat-card">
                  <Icon size={17} aria-hidden="true" />
                  <span className="profile-stat-label">{label}</span>
                  <strong className="profile-stat-value">{value}</strong>
                </div>
              ))}
            </div>
          </section>

          <section className="profile-section" aria-label="Logros">
            <h3 className="profile-section-title">
              <Trophy size={17} /> Logros
              {achievements.length > 0 && (
                <span className="profile-section-count">{unlockedCount}/{achievements.length}</span>
              )}
            </h3>

            {achievements.length === 0 ? (
              <p className="profile-empty-text">Todavía no hay logros disponibles.</p>
            ) : (
              <div className="profile-achievements-list">
                {achievements.map((achievement) => (
                  <div
                    key={achievement.code}
                    className={`profile-achievement ${achievement.unlocked ? 'is-unlocked' : 'is-locked'}`}
                  >
                    <Star
                      size={17}
                      className="profile-achievement-star"
                      fill={achievement.unlocked ? 'currentColor' : 'none'}
                      aria-hidden="true"
                    />
                    <div className="profile-achievement-body">
                      <strong>{achievement.nombre}</strong>
                      <span>{achievement.descripcion}</span>
                    </div>
                    <span className="profile-achievement-xp">+{achievement.xp_reward} XP</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {editOpen && data && (
        <ProfileEditModal
          user={user}
          data={data}
          onClose={() => setEditOpen(false)}
          onEditImage={(target) => setImageTarget(target)}
          onSaved={handleEditSaved}
          onUserUpdated={onProfileUpdated}
        />
      )}

      {imageTarget && data && (
        <ProfileImageEditor
          target={imageTarget}
          currentUrl={imageTarget === 'avatar' ? (profile.avatar_url || '') : (profile.banner_url || '')}
          onClose={() => setImageTarget(null)}
          onSaved={handleImageSaved}
        />
      )}
    </div>
  );
};

export default ProfilePage;
