import React, { useState, useEffect } from 'react';
import { streamingAPI } from '../services/api';
import useModal from '../hooks/useModal';
import { useI18n } from '../i18n';

const parseCapitulos = (value) => {
  if (value === '' || value === null || value === undefined) return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : 0;
};

const AddAnimeModal = ({ show, onClose, onAdd }) => {
  const { t } = useI18n();
  const [formData, setFormData] = useState({
    nombre: '',
    capitulos_vistos: '',
    streaming_service_id: '',
    streaming_url: ''
  });
  const [services, setServices] = useState([]);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const containerRef = useModal(onClose, { enabled: show });

  useEffect(() => {
    if (!show) return undefined;
    let cancelled = false;

    streamingAPI.getServices()
      .then((list) => {
        if (!cancelled) setServices(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        if (!cancelled) setServices([]);
      });

    return () => { cancelled = true; };
  }, [show]);

  // Efecto para manejar la tecla Enter
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Enter' && show && formData.nombre.trim()) {
        e.preventDefault();
        handleSubmit();
      }
    };

    if (show) {
      window.addEventListener('keydown', handleKeyDown);
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show, formData, onClose]);

  if (!show) return null;

  const handleSubmit = async () => {
    if (!formData.nombre.trim() || submitting) return;

    setFormError('');
    const servicioId = formData.streaming_service_id;
    const streamingUrl = formData.streaming_url.trim();

    if (streamingUrl && !servicioId) {
      setFormError(t('addAnime.serviceRequired'));
      return;
    }
    if (streamingUrl) {
      try {
        const parsed = new URL(streamingUrl);
        if (parsed.protocol !== 'https:') throw new Error();
      } catch {
        setFormError(t('addAnime.urlError'));
        return;
      }
    }

    setSubmitting(true);
    try {
      const payload = {
        nombre: formData.nombre.trim(),
        capitulos_vistos: parseCapitulos(formData.capitulos_vistos)
      };
      if (servicioId) {
        payload.streaming_service_id = Number(servicioId);
        payload.streaming_url = streamingUrl;
      }
      const result = await onAdd(payload);
      // Solo limpiar el formulario si el alta fue exitosa.
      if (result !== false) {
        setFormData({
          nombre: '',
          capitulos_vistos: '',
          streaming_service_id: '',
          streaming_url: ''
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const styles = {
    overlay: {
      position: 'fixed',
      inset: 0,
      background: 'rgba(0, 0, 0, 0.5)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 50
    },
    modal: {
      background: 'var(--surface)',
      borderRadius: '0.5rem',
      padding: '1.5rem',
      maxWidth: '28rem',
      width: '100%',
      margin: '0 1rem'
    },
    title: {
      fontSize: '1.5rem',
      fontWeight: 'bold',
      marginBottom: '1rem',
      color: 'var(--text-strong)'
    },
    formContainer: {
      display: 'flex',
      flexDirection: 'column',
      gap: '1rem'
    },
    label: {
      display: 'block',
      fontSize: '0.875rem',
      fontWeight: '600',
      marginBottom: '0.25rem',
      color: 'var(--text-muted)'
    },
    input: {
      width: '100%',
      border: '1px solid var(--border-strong)',
      borderRadius: '0.5rem',
      padding: '0.5rem 0.75rem',
      fontSize: '1rem',
      boxSizing: 'border-box'
    },
    select: {
      width: '100%',
      border: '1px solid var(--border-strong)',
      borderRadius: '0.5rem',
      padding: '0.5rem 0.75rem',
      fontSize: '1rem',
      boxSizing: 'border-box',
      background: 'var(--surface)'
    },
    buttonContainer: {
      display: 'flex',
      gap: '0.5rem',
      marginTop: '1.5rem'
    },
    cancelButton: {
      flex: 1,
      background: 'var(--surface-2)',
      color: 'var(--text)',
      padding: '0.5rem 1rem',
      borderRadius: '0.5rem',
      border: 'none',
      cursor: 'pointer',
      fontWeight: '500',
      transition: 'background-color 0.2s'
    },
    submitButton: {
      flex: 1,
      background: 'var(--primary)',
      color: 'var(--on-primary)',
      padding: '0.5rem 1rem',
      borderRadius: '0.5rem',
      border: 'none',
      cursor: 'pointer',
      fontWeight: '500',
      transition: 'background-color 0.2s'
    },
    error: {
      background: 'var(--danger-bg)',
      border: '1px solid var(--danger-border)',
      color: 'var(--danger-text)',
      padding: '0.5rem 0.75rem',
      borderRadius: '0.5rem',
      fontSize: '0.8rem'
    },
    hint: {
      fontSize: '0.75rem',
      color: 'var(--text-subtle)',
      marginTop: '1rem',
      textAlign: 'center'
    }
  };

  return (
    <div style={styles.overlay} onClick={onClose}>
      <div
        ref={containerRef}
        style={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-anime-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="add-anime-title" style={styles.title}>{t('addAnime.title')}</h2>
        
        <div style={styles.formContainer}>
          <div>
            <label htmlFor="add-anime-nombre" style={styles.label}>{t('addAnime.name')}</label>
            <input
              id="add-anime-nombre"
              type="text"
              value={formData.nombre}
              onChange={(e) => setFormData({...formData, nombre: e.target.value})}
              style={styles.input}
              placeholder={t('addAnime.namePlaceholder')}
              required
              autoFocus
            />
          </div>

          <div>
            <label htmlFor="add-anime-capitulos" style={styles.label}>{t('addAnime.episodes')}</label>
            <input
              id="add-anime-capitulos"
              type="number"
              value={formData.capitulos_vistos}
              onChange={(e) => setFormData({...formData, capitulos_vistos: e.target.value})}
              style={styles.input}
              min="0"
              placeholder="0"
            />
          </div>

          <div>
            <label htmlFor="add-anime-streaming" style={styles.label}>{t('addAnime.whereWatching')}</label>
            <select
              id="add-anime-streaming"
              value={formData.streaming_service_id}
              onChange={(e) => setFormData({ ...formData, streaming_service_id: e.target.value })}
              style={styles.select}
              disabled={services.length === 0}
            >
              <option value="">
                {services.length === 0 ? t('addAnime.servicesUnavailable') : t('addAnime.chooseService')}
              </option>
              {services.map((service) => (
                <option key={service.id} value={service.id}>{service.nombre}</option>
              ))}
            </select>
            <input
              id="add-anime-streaming-url"
              type="url"
              value={formData.streaming_url}
              onChange={(e) => setFormData({ ...formData, streaming_url: e.target.value })}
              style={{ ...styles.input, marginTop: '0.5rem' }}
              placeholder={t('addAnime.urlPlaceholder')}
              aria-label={t('addAnime.urlPlaceholder')}
            />
          </div>

          {formError && (
            <div style={styles.error} role="alert">{formError}</div>
          )}

          <div style={styles.buttonContainer}>
            <button
              onClick={onClose}
              style={styles.cancelButton}
              onMouseOver={(e) => e.target.style.background = 'var(--border-strong)'}
              onMouseOut={(e) => e.target.style.background = 'var(--surface-2)'}
            >
              {t('common.cancel')}
            </button>
            <button
              onClick={handleSubmit}
              style={styles.submitButton}
              onMouseOver={(e) => e.target.style.background = 'var(--primary-hover)'}
              onMouseOut={(e) => e.target.style.background = 'var(--primary)'}
              disabled={!formData.nombre.trim() || submitting}
            >
              {submitting ? t('addAnime.adding') : t('addAnime.submit')}
            </button>
          </div>

          <p style={styles.hint} className="hide-mobile">
            {t('addAnime.hint', { enter: 'Enter', esc: 'Esc' })}
          </p>
        </div>
      </div>
    </div>
  );
};

export default AddAnimeModal;