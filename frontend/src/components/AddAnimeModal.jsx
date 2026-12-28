import React, { useState, useEffect } from 'react';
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
    capitulos_vistos: ''
  });
  const [submitting, setSubmitting] = useState(false);
  const containerRef = useModal(onClose, { enabled: show });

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

    setSubmitting(true);
    try {
      const payload = {
        nombre: formData.nombre.trim(),
        capitulos_vistos: parseCapitulos(formData.capitulos_vistos)
      };
      const result = await onAdd(payload);
      // Solo limpiar el formulario si el alta fue exitosa.
      if (result !== false) {
        setFormData({ nombre: '', capitulos_vistos: '' });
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