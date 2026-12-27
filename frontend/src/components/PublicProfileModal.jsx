import React, { useEffect, useState } from 'react';
import { X, Star, Trophy, Save, Loader2, User, Image as ImageIcon, Lock } from 'lucide-react';
import { profileAPI } from '../services/api';

const PublicProfileModal = ({ username, onClose }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [privateProfile, setPrivateProfile] = useState(false);
  const [data, setData] = useState(null);
  const [brokenBanner, setBrokenBanner] = useState('');

  const formatDate = (value) => {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  useEffect(() => {
    if (!username) return undefined;
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setError('');
      setPrivateProfile(false);
      setData(null);
      setBrokenBanner('');
      try {
        const result = await profileAPI.getPublic(username);
        if (!cancelled) setData(result);
      } catch (err) {
        if (!cancelled) {
          setPrivateProfile(err.code === 'PROFILE_PRIVATE');
          setError(err.message || 'No se pudo cargar el perfil');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => { cancelled = true; };
  }, [username]);

  useEffect(() => {
    if (!username) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [username, onClose]);

  if (!username) return null;

  const profile = data?.profile;
  const progress = data?.progress;
  const achievements = data?.achievements || [];
  const reviews = data?.reviews || [];
  const accent = profile?.accent_color || 'var(--primary)';
  const showBanner = Boolean(profile?.banner_url) && brokenBanner !== profile.banner_url;

  return (
    <div className="social-overlay" onClick={onClose}>
      <div
        className="social-modal"
        role="dialog"
        aria-modal="true"
        aria-label={`Perfil de ${username}`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="social-head">
          <span className="social-head-title"><User size={18} /> Perfil de @{profile?.username || username}</span>
          <button type="button" className="anime-details-close" onClick={onClose} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>

        <div className="social-body">
          {error && !privateProfile && <div className="anime-details-error">{error}</div>}

          {loading ? (
            <div className="anime-details-loading">
              <Loader2 size={20} className="spin" /> Cargando perfil...
            </div>
          ) : privateProfile ? (
            <div className="public-profile-private">
              <Lock size={30} />
              <strong>Este perfil es privado</strong>
              <span>Pedile a @{username} que active su perfil público para poder verlo.</span>
            </div>
          ) : profile ? (
            <>
              {showBanner ? (
                <div className="profile-cover public-profile-cover">
                  <img
                    src={profile.banner_url}
                    alt={`Banner de ${profile.username}`}
                    onError={() => setBrokenBanner(profile.banner_url)}
                  />
                </div>
              ) : (
                <div
                  className="profile-cover profile-cover-placeholder public-profile-cover public-profile-cover-placeholder"
                  style={{ '--profile-accent': accent }}
                  aria-label="Portada predeterminada"
                >
                  <ImageIcon size={30} aria-hidden="true" />
                </div>
              )}

              <section
                className="social-section"
                style={{ flexDirection: 'row', alignItems: 'center', gap: '0.85rem' }}
              >
                <div style={{
                  width: '64px', height: '64px', borderRadius: '999px', overflow: 'hidden',
                  border: `2px solid ${accent}`, background: 'var(--sunken)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                }}>
                  {profile.avatar_url ? (
                    <img
                      src={profile.avatar_url}
                      alt={profile.username}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      onError={(event) => { event.currentTarget.style.display = 'none'; }}
                    />
                  ) : (
                    <User size={26} />
                  )}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, color: 'var(--text-strong)' }}>@{profile.username}</div>
                  {profile.bio && (
                    <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                      {profile.bio}
                    </div>
                  )}
                  {profile.favorite_anime_nombre && (
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-subtle)', marginTop: '0.3rem' }}>
                      Anime favorito: {profile.favorite_anime_nombre}
                    </div>
                  )}
                </div>
              </section>

              <section className="social-section">
                <h4><Star size={16} /> Progreso</h4>
                <div style={{
                  background: 'var(--sunken)', border: '1px solid var(--border)',
                  borderRadius: '0.75rem', padding: '0.75rem'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                    <strong style={{ color: 'var(--text-strong)' }}>Nivel {progress?.level || 1}</strong>
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-subtle)' }}>{progress?.totalXp || 0} XP</span>
                  </div>
                  <div style={{ height: '8px', background: 'var(--border)', borderRadius: '999px', overflow: 'hidden' }}>
                    <div style={{
                      height: '100%',
                      width: `${Math.min(100, ((progress?.xpIntoLevel || 0) / (progress?.xpForNextLevel || 100)) * 100)}%`,
                      background: accent
                    }} />
                  </div>
                </div>
                <div style={{
                  display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.4rem 0.75rem',
                  fontSize: '0.78rem', color: 'var(--text-muted)'
                }}>
                  <span>Episodios: <strong style={{ color: 'var(--text-strong)' }}>{progress?.episodesWatched || 0}</strong></span>
                  <span>Completados: <strong style={{ color: 'var(--text-strong)' }}>{progress?.animesCompleted || 0}</strong></span>
                  <span>Racha actual: <strong style={{ color: 'var(--text-strong)' }}>{progress?.currentStreak || 0}</strong></span>
                  <span>Racha máxima: <strong style={{ color: 'var(--text-strong)' }}>{progress?.longestStreak || 0}</strong></span>
                </div>
              </section>

              <section className="social-section">
                <h4><Trophy size={16} /> Logros ({achievements.length})</h4>
                {achievements.length === 0 ? (
                  <p className="anime-details-empty">Este usuario todavía no desbloqueó logros.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    {achievements.map((achievement) => (
                      <div
                        key={achievement.code}
                        style={{
                          display: 'flex', alignItems: 'center', gap: '0.55rem',
                          padding: '0.5rem 0.6rem', borderRadius: '0.5rem',
                          border: '1px solid var(--border)', background: 'var(--success-bg)'
                        }}
                      >
                        <Star size={16} style={{ color: 'var(--star)', flexShrink: 0 }} fill="var(--star)" />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-strong)' }}>
                            {achievement.nombre}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-subtle)' }}>
                            {achievement.descripcion}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {reviews.length > 0 && (
                <section className="social-section">
                  <h4><Save size={16} /> Reseñas / notas</h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {reviews.map((review) => (
                      <div
                        key={review.id}
                        style={{
                          padding: '0.5rem 0.6rem', borderRadius: '0.5rem',
                          border: '1px solid var(--border)', background: 'var(--sunken)',
                          fontSize: '0.82rem', color: 'var(--text-strong)', lineHeight: '1.4'
                        }}
                      >
                        <div style={{ fontWeight: 600, color: accent, marginBottom: '0.15rem' }}>
                          {review.nombre}
                        </div>
                        <div style={{ whiteSpace: 'pre-wrap' }}>{review.nota}</div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-subtle)', marginTop: '0.25rem' }}>
                          {review.estado} · {formatDate(review.updated_at)}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};

export default PublicProfileModal;
