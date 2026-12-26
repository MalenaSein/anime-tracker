import React, { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, Loader2, Trash2, Upload, X } from 'lucide-react';
import { profileAPI } from '../services/api';

const TARGET_LABELS = {
  avatar: { title: 'Editar foto de perfil', upload: 'Subir foto', remove: 'Quitar foto de perfil', maxBytes: 1024 * 1024 },
  banner: { title: 'Editar banner', upload: 'Subir banner', remove: 'Quitar banner', maxBytes: 2 * 1024 * 1024 }
};

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
    reader.readAsDataURL(file);
  });
}

const ProfileImageEditor = ({ target, currentUrl, onClose, onSaved }) => {
  const labels = TARGET_LABELS[target];
  const [file, setFile] = useState(null);
  const [filePreview, setFilePreview] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => () => {
    if (filePreview) URL.revokeObjectURL(filePreview);
  }, [filePreview]);

  const previewUrl = filePreview || url.trim() || currentUrl || '';
  const trimmedUrl = url.trim();
  const canSave = Boolean(file) || Boolean(trimmedUrl && trimmedUrl !== (currentUrl || ''));

  const handleFileChange = (event) => {
    const nextFile = event.target.files?.[0];
    event.target.value = '';
    if (!nextFile) return;

    setError('');
    if (!/^image\/(png|jpe?g|webp)$/i.test(nextFile.type)) {
      setError('Formato no soportado. Usá PNG, JPG o WebP.');
      return;
    }
    if (nextFile.size > labels.maxBytes) {
      const megabytes = labels.maxBytes / (1024 * 1024);
      setError(`La imagen no puede superar ${megabytes} MB.`);
      return;
    }

    setUrl('');
    setFile(nextFile);
    setFilePreview(URL.createObjectURL(nextFile));
  };

  const handleUrlChange = (event) => {
    setUrl(event.target.value);
    setError('');
    if (file) {
      setFile(null);
      setFilePreview('');
    }
  };

  const handleSave = async (event) => {
    event.preventDefault();
    setError('');

    if (!canSave) {
      setError('Elegí una imagen o pegá una URL https.');
      return;
    }

    setSaving(true);
    try {
      let data;
      if (file) {
        const dataUrl = await readAsDataUrl(file);
        data = target === 'avatar'
          ? await profileAPI.uploadAvatar(dataUrl)
          : await profileAPI.uploadBanner(dataUrl);
      } else {
        if (!/^https:\/\//i.test(trimmedUrl)) {
          setError('La URL debe empezar con https://');
          return;
        }
        data = await profileAPI.updateMe(
          target === 'avatar' ? { avatar_url: trimmedUrl } : { banner_url: trimmedUrl }
        );
      }
      onSaved(data);
    } catch (err) {
      setError(err.message || 'No se pudo guardar la imagen');
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    setError('');
    setSaving(true);
    try {
      const data = target === 'avatar'
        ? await profileAPI.removeAvatar()
        : await profileAPI.removeBanner();
      onSaved(data);
    } catch (err) {
      setError(err.message || 'No se pudo quitar la imagen');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="profile-modal-overlay profile-image-overlay" onClick={onClose}>
      <div
        className="profile-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={labels.title}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="profile-sheet-head">
          <h3>{labels.title}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
            <X size={19} />
          </button>
        </div>

        {error && <div role="alert" className="form-error profile-sheet-alert">{error}</div>}

        <div className={`profile-image-preview profile-image-preview-${target}`}>
          {previewUrl ? (
            <img
              src={previewUrl}
              alt={`Vista previa de ${target === 'avatar' ? 'foto de perfil' : 'banner'}`}
              onError={(event) => { event.currentTarget.style.display = 'none'; }}
            />
          ) : (
            <span className="profile-image-preview-empty">
              <ImageIcon size={target === 'banner' ? 30 : 22} />
              Sin imagen
            </span>
          )}
        </div>

        <form onSubmit={handleSave}>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleFileChange}
            style={{ display: 'none' }}
          />

          <div className="profile-sheet-file-actions">
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => fileInputRef.current?.click()}
              disabled={saving}
            >
              <Upload size={16} /> {labels.upload}
            </button>
            {currentUrl && (
              <button
                type="button"
                className="btn btn-ghost profile-danger-btn"
                onClick={handleRemove}
                disabled={saving}
              >
                <Trash2 size={16} /> Quitar
              </button>
            )}
          </div>

          <label className="profile-sheet-label" htmlFor={`profile-image-url-${target}`}>
            O pegá una URL https
          </label>
          <input
            id={`profile-image-url-${target}`}
            type="url"
            className="profile-sheet-input"
            value={url}
            onChange={handleUrlChange}
            placeholder="https://..."
            disabled={saving}
          />

          <div className="profile-sheet-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving || !canSave}>
              {saving && <Loader2 size={16} className="spin" />}
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ProfileImageEditor;
