import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image as ImageIcon, Loader2, RotateCcw, Trash2, Upload, X, ZoomIn, ZoomOut } from 'lucide-react';
import { profileAPI } from '../services/api';
import useModal from '../hooks/useModal';
import { useI18n } from '../i18n';

const TARGET_LABELS = {
  avatar: { titleKey: 'image.avatar.title', uploadKey: 'image.avatar.upload', removeKey: 'image.avatar.remove', maxBytes: 1024 * 1024 },
  banner: { titleKey: 'image.banner.title', uploadKey: 'image.banner.upload', removeKey: 'image.banner.remove', maxBytes: 2 * 1024 * 1024 }
};

// Config del encuadre por destino: relación de aspecto y tamaño de salida en píxeles.
const CROP_CONFIG = {
  avatar: { outputWidth: 512, outputHeight: 512 },
  banner: { outputWidth: 1500, outputHeight: 500 }
};

// Tamaño del marco cuando no se puede medir el DOM (p. ej. tests con jsdom).
const DEFAULT_FRAME = {
  avatar: { width: 220, height: 220 },
  banner: { width: 440, height: 440 / 3 }
};

const MIN_ZOOM = 1;
const MAX_ZOOM = 3;

function clampOffset(offset, display, frame) {
  const minX = Math.min(0, frame.width - display.width);
  const minY = Math.min(0, frame.height - display.height);
  return {
    x: Math.min(0, Math.max(minX, offset.x)),
    y: Math.min(0, Math.max(minY, offset.y))
  };
}

const ProfileImageEditor = ({ target, currentUrl, onClose, onSaved }) => {
  const { t } = useI18n();
  const labels = TARGET_LABELS[target];
  const labelsText = { title: t(labels.titleKey), upload: t(labels.uploadKey), remove: t(labels.removeKey) };
  const cropConfig = CROP_CONFIG[target];
  const [file, setFile] = useState(null);
  const [filePreview, setFilePreview] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [naturalSize, setNaturalSize] = useState(null);
  const [frameSize, setFrameSize] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const fileInputRef = useRef(null);
  const frameRef = useRef(null);
  const dragState = useRef(null);
  const containerRef = useModal(onClose);

  useEffect(() => () => {
    if (filePreview) URL.revokeObjectURL(filePreview);
  }, [filePreview]);

  useEffect(() => {
    const element = frameRef.current;
    if (typeof ResizeObserver === 'undefined') {
      setFrameSize(DEFAULT_FRAME[target]);
      return undefined;
    }
    if (!element) return undefined;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0].contentRect;
      if (rect.width > 0 && rect.height > 0) {
        setFrameSize({ width: rect.width, height: rect.height });
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [target, naturalSize]);

  const frame = frameSize.width ? frameSize : DEFAULT_FRAME[target];

  const { scale, display } = useMemo(() => {
    if (!naturalSize || !frame.width || !frame.height) {
      return { scale: 0, display: { width: 0, height: 0 } };
    }
    const baseScale = Math.max(frame.width / naturalSize.width, frame.height / naturalSize.height);
    const nextScale = baseScale * zoom;
    return {
      scale: nextScale,
      display: { width: naturalSize.width * nextScale, height: naturalSize.height * nextScale }
    };
  }, [naturalSize, frame.width, frame.height, zoom]);

  // Al cargar la imagen (o cambiar el tamaño del marco) centramos y reseteamos el zoom.
  useEffect(() => {
    if (!naturalSize || !frame.width || !frame.height) return;
    const baseScale = Math.max(frame.width / naturalSize.width, frame.height / naturalSize.height);
    const nextDisplay = { width: naturalSize.width * baseScale, height: naturalSize.height * baseScale };
    setZoom(1);
    setOffset({
      x: (frame.width - nextDisplay.width) / 2,
      y: (frame.height - nextDisplay.height) / 2
    });
  }, [naturalSize, frame.width, frame.height]);

  const trimmedUrl = url.trim();
  const canSave = Boolean(trimmedUrl && trimmedUrl !== (currentUrl || '')) ||
    (Boolean(file) && Boolean(naturalSize) && scale > 0);

  const resetCrop = () => {
    if (!naturalSize || !frame.width || !frame.height) return;
    const baseScale = Math.max(frame.width / naturalSize.width, frame.height / naturalSize.height);
    const nextDisplay = { width: naturalSize.width * baseScale, height: naturalSize.height * baseScale };
    setZoom(1);
    setOffset({
      x: (frame.width - nextDisplay.width) / 2,
      y: (frame.height - nextDisplay.height) / 2
    });
  };

  const applyZoom = (nextZoom) => {
    if (!naturalSize || !frame.width || !frame.height || !scale) return;
    const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, nextZoom));
    const baseScale = Math.max(frame.width / naturalSize.width, frame.height / naturalSize.height);
    const nextScale = baseScale * clamped;
    const centerSourceX = (frame.width / 2 - offset.x) / scale;
    const centerSourceY = (frame.height / 2 - offset.y) / scale;
    const nextDisplay = { width: naturalSize.width * nextScale, height: naturalSize.height * nextScale };
    const nextOffset = clampOffset({
      x: frame.width / 2 - centerSourceX * nextScale,
      y: frame.height / 2 - centerSourceY * nextScale
    }, nextDisplay, frame);
    setZoom(clamped);
    setOffset(nextOffset);
  };

  const handlePointerDown = (event) => {
    if (!naturalSize || !scale) return;
    if (event.currentTarget.setPointerCapture) {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    dragState.current = {
      startX: event.clientX,
      startY: event.clientY,
      offsetX: offset.x,
      offsetY: offset.y
    };
  };

  const handlePointerMove = (event) => {
    if (!dragState.current || !scale) return;
    const dx = event.clientX - dragState.current.startX;
    const dy = event.clientY - dragState.current.startY;
    setOffset(clampOffset({
      x: dragState.current.offsetX + dx,
      y: dragState.current.offsetY + dy
    }, display, frame));
  };

  const handlePointerUp = () => {
    dragState.current = null;
  };

  const loadTargetImage = () => new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(t('image.processError')));
    image.src = filePreview;
  });

  const handleFileChange = (event) => {
    const nextFile = event.target.files?.[0];
    event.target.value = '';
    if (!nextFile) return;

    setError('');
    if (!/^image\/(png|jpe?g|webp)$/i.test(nextFile.type)) {
      setError(t('image.formatError'));
      return;
    }
    if (nextFile.size > labels.maxBytes) {
      const megabytes = labels.maxBytes / (1024 * 1024);
      setError(t('image.tooLarge', { mb: megabytes }));
      return;
    }

    const preview = URL.createObjectURL(nextFile);
    setUrl('');
    setNaturalSize(null);
    setFile(nextFile);
    setFilePreview(preview);

    const probe = new Image();
    probe.onload = () => {
      setNaturalSize({ width: probe.naturalWidth || probe.width, height: probe.naturalHeight || probe.height });
    };
    probe.onerror = () => setError(t('image.readError'));
    probe.src = preview;
  };

  const handleUrlChange = (event) => {
    setUrl(event.target.value);
    setError('');
    if (file) {
      setFile(null);
      setFilePreview('');
      setNaturalSize(null);
    }
  };

  const buildCroppedImage = async () => {
    const image = await loadTargetImage();
    const canvas = document.createElement('canvas');
    canvas.width = cropConfig.outputWidth;
    canvas.height = cropConfig.outputHeight;
    const context = canvas.getContext('2d');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);

    const sourceX = -offset.x / scale;
    const sourceY = -offset.y / scale;
    const sourceWidth = frame.width / scale;
    const sourceHeight = frame.height / scale;

    context.drawImage(
      image,
      sourceX, sourceY, sourceWidth, sourceHeight,
      0, 0, canvas.width, canvas.height
    );
    return canvas.toDataURL('image/jpeg', 0.9);
  };

  const handleSave = async (event) => {
    event.preventDefault();
    setError('');

    if (!canSave) {
      setError(file ? t('image.waitLoad') : t('image.chooseOrUrl'));
      return;
    }

    setSaving(true);
    try {
      let data;
      if (file) {
        const dataUrl = await buildCroppedImage();
        data = target === 'avatar'
          ? await profileAPI.uploadAvatar(dataUrl)
          : await profileAPI.uploadBanner(dataUrl);
      } else {
        if (!/^https:\/\//i.test(trimmedUrl)) {
          setError(t('image.urlHttps'));
          return;
        }
        data = await profileAPI.updateMe(
          target === 'avatar' ? { avatar_url: trimmedUrl } : { banner_url: trimmedUrl }
        );
      }
      onSaved(data);
    } catch (err) {
      setError(err.message || t('image.saveError'));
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
      setError(err.message || t('image.removeError'));
    } finally {
      setSaving(false);
    }
  };

  const previewUrl = filePreview || trimmedUrl || currentUrl || '';

  return (
    <div className="profile-modal-overlay profile-image-overlay" onClick={onClose}>
      <div
        className="profile-sheet"
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-label={labelsText.title}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="profile-sheet-head">
          <h3>{labelsText.title}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            <X size={19} />
          </button>
        </div>

        {error && <div role="alert" className="form-error profile-sheet-alert">{error}</div>}

        {file ? (
          <div className="profile-crop">
            <div
              ref={frameRef}
              className={`profile-crop-stage profile-crop-stage-${target}`}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              role="img"
              aria-label={t('image.cropAria', { type: target === 'avatar' ? t('image.cropTypeAvatar') : t('image.cropTypeBanner') })}
            >
              {naturalSize && scale > 0 && (
                <img
                  className="profile-crop-image"
                  src={filePreview}
                  alt=""
                  draggable={false}
                  style={{
                    width: `${display.width}px`,
                    height: `${display.height}px`,
                    transform: `translate(${offset.x}px, ${offset.y}px)`
                  }}
                />
              )}
            </div>

            <div className="profile-crop-controls">
              <button
                type="button"
                className="icon-btn profile-crop-zoom-btn"
                onClick={() => applyZoom(zoom - 0.25)}
                disabled={saving || zoom <= MIN_ZOOM}
                aria-label={t('image.zoomOut')}
              >
                <ZoomOut size={16} />
              </button>
              <input
                type="range"
                className="profile-crop-range"
                min={MIN_ZOOM}
                max={MAX_ZOOM}
                step={0.01}
                value={zoom}
                onChange={(event) => applyZoom(Number(event.target.value))}
                disabled={saving || !naturalSize}
                aria-label={t('image.zoomLevel')}
              />
              <button
                type="button"
                className="icon-btn profile-crop-zoom-btn"
                onClick={() => applyZoom(zoom + 0.25)}
                disabled={saving || zoom >= MAX_ZOOM}
                aria-label={t('image.zoomIn')}
              >
                <ZoomIn size={16} />
              </button>
              <button
                type="button"
                className="btn btn-ghost profile-crop-reset"
                onClick={resetCrop}
                disabled={saving || !naturalSize}
              >
                <RotateCcw size={14} /> {t('image.reset')}
              </button>
            </div>

            <p className="profile-crop-hint">{t('image.cropHint')}</p>
          </div>
        ) : (
          <div className={`profile-image-preview profile-image-preview-${target}`}>
            {previewUrl ? (
              <img
                src={previewUrl}
                alt={t('image.previewAlt', { type: target === 'avatar' ? t('image.cropTypeAvatar') : t('image.cropTypeBanner') })}
                onError={(event) => { event.currentTarget.style.display = 'none'; }}
              />
            ) : (
              <span className="profile-image-preview-empty">
                <ImageIcon size={target === 'banner' ? 30 : 22} />
                {t('image.noImage')}
              </span>
            )}
          </div>
        )}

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
              <Upload size={16} /> {labelsText.upload}
            </button>
            {currentUrl && (
              <button
                type="button"
                className="btn btn-ghost profile-danger-btn"
                onClick={handleRemove}
                disabled={saving}
              >
                <Trash2 size={16} /> {t('image.remove')}
              </button>
            )}
          </div>

          <label className="profile-sheet-label" htmlFor={`profile-image-url-${target}`}>
            {t('image.urlLabel')}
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
              {t('common.cancel')}
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving || !canSave}>
              {saving && <Loader2 size={16} className="spin" />}
              {saving ? t('common.saving') : t('common.save')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ProfileImageEditor;
