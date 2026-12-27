import React, { useEffect, useState } from 'react';
import { Image as ImageIcon, Loader2, Save, User, X } from 'lucide-react';
import { animeAPI, authAPI, profileAPI } from '../services/api';
import useModal from '../hooks/useModal';

const ProfileEditModal = ({ user, data, onClose, onEditImage, onSaved, onUserUpdated }) => {
  const profile = data?.profile || {};
  const [username, setUsername] = useState(user?.username || '');
  const [bio, setBio] = useState(profile.bio || '');
  const [accentColor, setAccentColor] = useState(profile.accent_color || '#8e3a4b');
  const [favoriteAnimeId, setFavoriteAnimeId] = useState(
    profile.favorite_anime_id ? String(profile.favorite_anime_id) : ''
  );
  const [isPublic, setIsPublic] = useState(profile.is_public === true);
  const [animes, setAnimes] = useState([]);
  const [loadingAnimes, setLoadingAnimes] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const containerRef = useModal(onClose);

  useEffect(() => {
    let cancelled = false;

    const loadAnimes = async () => {
      try {
        const list = await animeAPI.getAll();
        if (!cancelled) setAnimes(Array.isArray(list) ? list : []);
      } catch {
        if (!cancelled) setAnimes([]);
      } finally {
        if (!cancelled) setLoadingAnimes(false);
      }
    };

    loadAnimes();
    return () => { cancelled = true; };
  }, []);

  const avatarUrl = profile.avatar_url || '';
  const bannerUrl = profile.banner_url || '';

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');

    const trimmedUsername = username.trim();
    if (trimmedUsername.length < 3 || trimmedUsername.length > 50) {
      setError('El nombre de usuario debe tener entre 3 y 50 caracteres');
      return;
    }

    setSaving(true);
    let nextUser = { ...user };
    let usernameChanged = false;
    try {
      if (trimmedUsername !== user.username) {
        const result = await authAPI.changeUsername(trimmedUsername);
        nextUser = { ...nextUser, username: result.user?.username || trimmedUsername };
        usernameChanged = true;
      }

      const updated = await profileAPI.updateMe({
        bio,
        accent_color: accentColor,
        favorite_anime_id: favoriteAnimeId ? Number(favoriteAnimeId) : null,
        is_public: isPublic
      });

      nextUser = {
        ...nextUser,
        avatarUrl: updated.profile?.avatar_url || null,
        accentColor: updated.profile?.accent_color || '#8e3a4b'
      };
      localStorage.setItem('user', JSON.stringify(nextUser));
      onSaved(updated, nextUser);
    } catch (err) {
      if (usernameChanged) {
        localStorage.setItem('user', JSON.stringify(nextUser));
        if (onUserUpdated) onUserUpdated(nextUser);
      }
      setError(err.message || 'No se pudo guardar el perfil');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="profile-modal-overlay" onClick={onClose}>
      <div
        className="profile-sheet profile-edit-sheet"
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-label="Editar perfil"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="profile-sheet-head">
          <h3>Editar perfil</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
            <X size={19} />
          </button>
        </div>

        {error && <div role="alert" className="form-error profile-sheet-alert">{error}</div>}

        <div className="profile-edit-photos">
          <button type="button" className="profile-edit-photo-btn" onClick={() => onEditImage('avatar')}>
            <span className="profile-edit-photo-thumb profile-edit-photo-thumb-avatar">
              {avatarUrl ? <img src={avatarUrl} alt="" /> : <User size={20} />}
            </span>
            <span>
              <strong>Foto de perfil</strong>
              <small>{avatarUrl ? 'Cambiar foto' : 'Agregar foto'}</small>
            </span>
          </button>

          <button type="button" className="profile-edit-photo-btn" onClick={() => onEditImage('banner')}>
            <span className="profile-edit-photo-thumb profile-edit-photo-thumb-banner">
              {bannerUrl ? <img src={bannerUrl} alt="" /> : <ImageIcon size={20} />}
            </span>
            <span>
              <strong>Banner</strong>
              <small>{bannerUrl ? 'Cambiar banner' : 'Agregar banner'}</small>
            </span>
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="profile-field">
            <label htmlFor="profile-edit-username">Nombre de usuario</label>
            <input
              id="profile-edit-username"
              type="text"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              minLength={3}
              maxLength={50}
              required
              disabled={saving}
            />
          </div>

          <div className="profile-field">
            <label htmlFor="profile-edit-bio">Biografía ({bio.length}/160)</label>
            <textarea
              id="profile-edit-bio"
              value={bio}
              onChange={(event) => setBio(event.target.value)}
              maxLength={160}
              placeholder="Contá algo sobre vos o tu anime favorito"
              disabled={saving}
            />
          </div>

          <div className="profile-field">
            <label htmlFor="profile-edit-favorite">Anime favorito</label>
            <select
              id="profile-edit-favorite"
              value={favoriteAnimeId}
              onChange={(event) => setFavoriteAnimeId(event.target.value)}
              disabled={saving || loadingAnimes}
            >
              <option value="">{loadingAnimes ? 'Cargando animes...' : 'Sin favorito'}</option>
              {animes.map((anime) => (
                <option key={anime.id} value={anime.id}>{anime.nombre}</option>
              ))}
            </select>
          </div>

          <div className="profile-field profile-field-inline">
            <label htmlFor="profile-edit-accent">Color de acento</label>
            <input
              id="profile-edit-accent"
              type="color"
              value={accentColor}
              onChange={(event) => setAccentColor(event.target.value)}
              disabled={saving}
            />
          </div>

          <label className="profile-public-toggle">
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(event) => setIsPublic(event.target.checked)}
              disabled={saving}
            />
            <span>
              Perfil público
              <small>Si está desactivado, otros usuarios no pueden ver tu perfil por @{username || user.username}.</small>
            </span>
          </label>

          <div className="profile-sheet-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? <Loader2 size={16} className="spin" /> : <Save size={16} />}
              {saving ? 'Guardando...' : 'Guardar perfil'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ProfileEditModal;
