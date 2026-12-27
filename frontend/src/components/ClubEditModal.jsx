import React, { useState } from 'react';
import { X, Loader2, Image as ImageIcon, Upload, Lock, Trash2 } from 'lucide-react';
import { clubAPI } from '../services/api';
import useModal from '../hooks/useModal';

const MAX_AVATAR_BYTES = 1024 * 1024;
const MAX_COVER_BYTES = 2 * 1024 * 1024;

const readFileAsDataUrl = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
  reader.readAsDataURL(file);
});

const ClubEditModal = ({ club, onClose, onSaved }) => {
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
      setError(`La imagen no puede superar ${mb} MB`);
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
    } catch (err) {
      setError(err.message || 'No se pudo leer la imagen');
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
      setError('El nombre del club debe tener entre 3 y 80 caracteres');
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
      setError(err.message || 'No se pudo guardar el club');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="wa-club-edit-modal" ref={containerRef} role="dialog" aria-modal="true" aria-label={`Editar ${club.name}`}>
      <div className="wa-club-edit-header">
        <button type="button" className="wa-action-btn" onClick={onClose} aria-label="Cerrar">
          <X size={18} />
        </button>
        <span className="wa-club-edit-title">Editar club</span>
      </div>

      <form className="wa-club-edit-body" onSubmit={handleSubmit}>
        {error && <div className="anime-details-error" role="alert">{error}</div>}

        <div className="wa-club-edit-cover">
          {coverPreview ? (
            <img src={coverPreview} alt="Portada del club" onError={(event) => { event.currentTarget.style.display = 'none'; }} />
          ) : (
            <span className="wa-club-edit-cover-placeholder"><ImageIcon size={26} /> Sin portada</span>
          )}
          <div className="wa-club-edit-cover-actions">
            <label className="btn-details-secondary wa-file-btn">
              <Upload size={14} /> Subir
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
              <Trash2 size={14} /> Quitar
            </button>
          </div>
        </div>
        <input
          type="text"
          value={coverUrlInput}
          onChange={(event) => { setCoverUrlInput(event.target.value); setCoverData(null); setCoverCleared(false); }}
          className="anime-details-input"
          placeholder="o pegá una URL https de portada"
          aria-label="URL de portada"
        />

        <div className="wa-club-edit-avatar-row">
          <span className="wa-club-edit-avatar">
            {avatarPreview ? (
              <img src={avatarPreview} alt="Foto del club" onError={(event) => { event.currentTarget.style.display = 'none'; }} />
            ) : (
              <span className="wa-club-initials">{(club.name || '?').charAt(0).toUpperCase()}</span>
            )}
          </span>
          <div className="wa-club-edit-avatar-actions">
            <label className="btn-details-secondary wa-file-btn">
              <Upload size={14} /> Subir foto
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
              <Trash2 size={14} /> Quitar
            </button>
          </div>
        </div>
        <input
          type="text"
          value={avatarUrlInput}
          onChange={(event) => { setAvatarUrlInput(event.target.value); setAvatarData(null); setAvatarCleared(false); }}
          className="anime-details-input"
          placeholder="o pegá una URL https de foto"
          aria-label="URL de foto"
        />

        <input
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="anime-details-input"
          placeholder="Nombre del club"
          aria-label="Nombre del club"
          maxLength={80}
        />
        <textarea
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          className="anime-details-textarea"
          placeholder="Descripción (opcional)"
          aria-label="Descripción del club"
          maxLength={300}
        />
        <label className="wa-create-private">
          <input
            type="checkbox"
            checked={isPrivate}
            onChange={(event) => setIsPrivate(event.target.checked)}
          />
          <span><Lock size={12} /> Club privado (solo por invitación)</span>
        </label>

        <div className="wa-club-edit-actions">
          <button type="button" className="btn-details-secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button type="submit" className="btn-details-primary" disabled={busy}>
            {busy ? <><Loader2 size={14} className="spin" /> Guardando...</> : 'Guardar cambios'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default ClubEditModal;
