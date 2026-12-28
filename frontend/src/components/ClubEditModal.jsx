import React, { useState } from 'react';
import { X, Loader2, Image as ImageIcon, Upload, Lock, Trash2 } from 'lucide-react';
import { clubAPI } from '../services/api';
import useModal from '../hooks/useModal';
import { useI18n } from '../i18n';

const MAX_AVATAR_BYTES = 1024 * 1024;
const MAX_COVER_BYTES = 2 * 1024 * 1024;

const readFileAsDataUrl = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(new Error('read-error'));
  reader.readAsDataURL(file);
});

const ClubEditModal = ({ club, onClose, onSaved }) => {
  const { t } = useI18n();
  const [name, setName] = useState(club.name || '');
  const [description, setDescription] = useState(club.description || '');
  const [isPrivate, setIsPrivate] = useState(Boolean(club.is_private));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const containerRef = useModal(onClose);

  const [avatarData, setAvatarData] = useState(null);
  const [avatarUrlInput, setAvatarUrlInput] = useState('');
  const [avatarCleared, setAvatarCleared] = useState(false);

  const [coverData, setCoverData] = useState(null);
  const [coverUrlInput, setCoverUrlInput] = useState('');
  const [coverCleared, setCoverCleared] = useState(false);

  const avatarPreview = avatarData || avatarUrlInput.trim() || (avatarCleared ? '' : (club.avatar_url || ''));
  const coverPreview = coverData || coverUrlInput.trim() || (coverCleared ? '' : (club.cover_url || ''));

  const handleFile = async (kind, file) => {
    if (!file) return;
    setError('');
    const maxBytes = kind === 'cover' ? MAX_COVER_BYTES : MAX_AVATAR_BYTES;
    if (file.size > maxBytes) {
      const mb = Math.max(1, Math.round(maxBytes / (1024 * 1024)));
      setError(t('clubEdit.imageTooLarge', { mb }));
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      if (kind === 'cover') {
        setCoverData(dataUrl);
        setCoverUrlInput('');
        setCoverCleared(false);
      } else {
        setAvatarData(dataUrl);
        setAvatarUrlInput('');
        setAvatarCleared(false);
      }
    } catch {
      setError(t('clubEdit.readError'));
    }
  };

  const imagePayload = (kind) => {
    const data = kind === 'cover' ? coverData : avatarData;
    const urlInput = (kind === 'cover' ? coverUrlInput : avatarUrlInput).trim();
    const cleared = kind === 'cover' ? coverCleared : avatarCleared;
    if (data) return data;
    if (urlInput) return urlInput;
    if (cleared) return '';
    return undefined;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (trimmedName.length < 3 || trimmedName.length > 80) {
      setError(t('clubEdit.nameLength'));
      return;
    }
    setError('');
    setBusy(true);
    const payload = {
      name: trimmedName,
      description: description.trim(),
      is_private: isPrivate
    };
    const avatarPayload = imagePayload('avatar');
    const coverPayload = imagePayload('cover');
    if (avatarPayload !== undefined) payload.avatar_url = avatarPayload;
    if (coverPayload !== undefined) payload.cover_url = coverPayload;

    try {
      const updated = await clubAPI.update(club.id, payload);
      onSaved(updated);
    } catch (err) {
      setError(err.message || t('clubEdit.saveError'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="wa-club-edit-modal" ref={containerRef} role="dialog" aria-modal="true" aria-label={t('clubEdit.aria', { club: club.name })}>
      <div className="wa-club-edit-header">
        <button type="button" className="wa-action-btn" onClick={onClose} aria-label={t('common.close')}>
          <X size={18} />
        </button>
        <span className="wa-club-edit-title">{t('clubEdit.title')}</span>
      </div>

      <form className="wa-club-edit-body" onSubmit={handleSubmit}>
        {error && <div className="anime-details-error" role="alert">{error}</div>}

        <div className="wa-club-edit-cover">
          {coverPreview ? (
            <img src={coverPreview} alt={t('clubEdit.coverAlt')} onError={(event) => { event.currentTarget.style.display = 'none'; }} />
          ) : (
            <span className="wa-club-edit-cover-placeholder"><ImageIcon size={26} /> {t('clubEdit.noCover')}</span>
          )}
          <div className="wa-club-edit-cover-actions">
            <label className="btn-details-secondary wa-file-btn">
              <Upload size={14} /> {t('clubEdit.upload')}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(event) => handleFile('cover', event.target.files?.[0])}
                hidden
              />
            </label>
            <button
              type="button"
              className="btn-details-secondary"
              onClick={() => { setCoverData(null); setCoverUrlInput(''); setCoverCleared(true); }}
            >
              <Trash2 size={14} /> {t('clubEdit.remove')}
            </button>
          </div>
        </div>
        <input
          type="text"
          value={coverUrlInput}
          onChange={(event) => { setCoverUrlInput(event.target.value); setCoverData(null); setCoverCleared(false); }}
          className="anime-details-input"
          placeholder={t('clubEdit.coverUrlPlaceholder')}
          aria-label={t('clubEdit.coverUrlAria')}
        />

        <div className="wa-club-edit-avatar-row">
          <span className="wa-club-edit-avatar">
            {avatarPreview ? (
              <img src={avatarPreview} alt={t('clubEdit.avatarAlt')} onError={(event) => { event.currentTarget.style.display = 'none'; }} />
            ) : (
              <span className="wa-club-initials">{(club.name || '?').charAt(0).toUpperCase()}</span>
            )}
          </span>
          <div className="wa-club-edit-avatar-actions">
            <label className="btn-details-secondary wa-file-btn">
              <Upload size={14} /> {t('clubEdit.uploadPhoto')}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(event) => handleFile('avatar', event.target.files?.[0])}
                hidden
              />
            </label>
            <button
              type="button"
              className="btn-details-secondary"
              onClick={() => { setAvatarData(null); setAvatarUrlInput(''); setAvatarCleared(true); }}
            >
              <Trash2 size={14} /> {t('clubEdit.remove')}
            </button>
          </div>
        </div>
        <input
          type="text"
          value={avatarUrlInput}
          onChange={(event) => { setAvatarUrlInput(event.target.value); setAvatarData(null); setAvatarCleared(false); }}
          className="anime-details-input"
          placeholder={t('clubEdit.avatarUrlPlaceholder')}
          aria-label={t('clubEdit.avatarUrlAria')}
        />

        <input
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="anime-details-input"
          placeholder={t('clubEdit.namePlaceholder')}
          aria-label={t('clubEdit.nameAria')}
          maxLength={80}
        />
        <textarea
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          className="anime-details-textarea"
          placeholder={t('clubEdit.descriptionPlaceholder')}
          aria-label={t('clubEdit.descriptionAria')}
          maxLength={300}
        />
        <label className="wa-create-private">
          <input
            type="checkbox"
            checked={isPrivate}
            onChange={(event) => setIsPrivate(event.target.checked)}
          />
          <span><Lock size={12} /> {t('clubEdit.private')}</span>
        </label>

        <div className="wa-club-edit-actions">
          <button type="button" className="btn-details-secondary" onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn-details-primary" disabled={busy}>
            {busy ? <><Loader2 size={14} className="spin" /> {t('common.saving')}</> : t('clubEdit.save')}
          </button>
        </div>
      </form>
    </div>
  );
};

export default ClubEditModal;
