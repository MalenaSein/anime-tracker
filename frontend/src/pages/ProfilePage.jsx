import React, { useEffect, useState } from 'react';
import {
  ArrowLeft, BarChart3, Camera, CheckCircle2, Image as ImageIcon, Loader2, LogOut, Pencil,
  PlayCircle, Settings, Star, TrendingUp, Trophy, User, Zap
} from 'lucide-react';
import { profileAPI } from '../services/api';
import ProfileEditModal from '../components/ProfileEditModal';
import ProfileImageEditor from '../components/ProfileImageEditor';
import { useI18n } from '../i18n';

const ProfilePage = ({ user, onOpenSettings, onLogout, onProfileUpdated, onBack }) => {
  const { t } = useI18n();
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
        if (!cancelled) setError(err.message || t('profile.loadError'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => { cancelled = true; };
  }, [reloadKey, t]);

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
    setNotice(target === 'avatar' ? t('profile.avatarUpdated') : t('profile.bannerUpdated'));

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
    setNotice(t('profile.updated'));
    if (onProfileUpdated) onProfileUpdated(updatedUser);
  };

  const stats = [
    { label: t('profile.statEpisodes'), value: progress.episodesWatched || 0, Icon: PlayCircle },
    { label: t('profile.statTopGenre'), value: progress.topGenre || t('profile.noGenre'), Icon: BarChart3 },
    { label: t('profile.statCompleted'), value: progress.animesCompleted || 0, Icon: CheckCircle2 },
    { label: t('profile.statLongestStreak'), value: progress.longestStreak || 0, Icon: TrendingUp }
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
              aria-label={t('common.back')}
              title={t('profile.backTitle')}
            >
              <ArrowLeft size={19} />
            </button>
          )}
          <h2 className="profile-page-title">{t('profile.pageTitle')}</h2>
        </div>
        <div className="profile-topbar-actions">
          <button
            type="button"
            className="icon-btn profile-action-btn"
            onClick={onOpenSettings}
            aria-label={t('settings.title')}
            title={t('settings.title')}
          >
            <Settings size={19} />
          </button>
          <button
            type="button"
            className="icon-btn profile-action-btn profile-logout-btn"
            onClick={onLogout}
            aria-label={t('common.logout')}
            title={t('common.logout')}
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
          <Loader2 size={20} className="spin" /> {t('profile.loading')}
        </div>
      ) : error && !data ? (
        <div role="alert" className="form-error profile-state">
          <span>{error}</span>
          <button type="button" className="btn btn-ghost" onClick={() => setReloadKey((key) => key + 1)}>
            {t('common.retry')}
          </button>
        </div>
      ) : (
        <>
          <section className="profile-hero" aria-label={t('profile.pageTitle')}>
            {showBanner ? (
              <button
                type="button"
                className="profile-cover profile-cover-button"
                onClick={() => setImageTarget('banner')}
                aria-label={t('profile.editBannerLabel')}
              >
                <img
                  src={bannerUrl}
                  alt={t('profile.bannerAlt', { username })}
                  onError={() => setBrokenBanner(bannerUrl)}
                />
                <span className="profile-image-hint"><Camera size={14} /> {t('profile.changeBanner')}</span>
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
                  aria-label={t('profile.editPhotoLabel')}
                >
                  <img
                    src={avatarUrl}
                    alt={t('profile.avatarAlt', { username })}
                    onError={() => setBrokenAvatar(avatarUrl)}
                  />
                  <span className="profile-avatar-hint"><Camera size={17} /></span>
                </button>
              ) : (
                <div className="profile-avatar profile-avatar-placeholder" aria-label={t('profile.noAvatar')}>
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
                    aria-label={t('profile.edit.title')}
                    title={t('profile.edit.title')}
                  >
                    <Pencil size={17} />
                  </button>
                </div>

                {profile.bio ? (
                  <p className="profile-bio">{profile.bio}</p>
                ) : (
                  <p className="profile-bio profile-bio-empty">{t('profile.bioEmpty')}</p>
                )}

                {profile.favorite_anime_nombre && (
                  <span className="profile-favorite">
                    <Star size={14} aria-hidden="true" /> {t('profile.favorite', { anime: profile.favorite_anime_nombre })}
                  </span>
                )}
              </div>
            </div>
          </section>

          <section className="profile-section" aria-label={t('profile.powerAndStats')}>
            <h3 className="profile-section-title"><Zap size={17} /> {t('profile.powerAndStats')}</h3>

            <div className="profile-power-card">
              <div className="profile-power-head">
                <div>
                  <span className="profile-stat-label">{t('profile.power')}</span>
                  <strong className="profile-power-value">{totalXp} XP</strong>
                </div>
                <div className="profile-level-box">
                  <span className="profile-stat-label">{t('profile.levelLabel')}</span>
                  <strong className="profile-power-value">{level}</strong>
                </div>
              </div>

              <div
                className="profile-progress-track"
                role="progressbar"
                aria-label={t('profile.levelProgress')}
                aria-valuemin={0}
                aria-valuemax={xpForNextLevel}
                aria-valuenow={xpIntoLevel}
              >
                <div className="profile-progress-fill" style={{ width: `${xpPercent}%` }} />
              </div>
              <div className="profile-progress-caption">
                {t('profile.xpForNext', { current: xpIntoLevel, next: xpForNextLevel })}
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

          <section className="profile-section" aria-label={t('profile.achievementsTitle')}>
            <h3 className="profile-section-title">
              <Trophy size={17} /> {t('profile.achievementsTitle')}
              {achievements.length > 0 && (
                <span className="profile-section-count">{unlockedCount}/{achievements.length}</span>
              )}
            </h3>

            {achievements.length === 0 ? (
              <p className="profile-empty-text">{t('profile.noAchievementsAvailable')}</p>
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
