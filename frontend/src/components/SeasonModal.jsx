import React, { useEffect, useState } from 'react';
const SeasonModal = ({ show, onClose, animes, onSelect }) => {
  const [error, setError] = useState('');
  const [selecting, setSelecting] = useState(false);
  const titleId = 'season-modal-title';

  useEffect(() => {
    if (!show) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [show, onClose]);

  if (!show) return null;

  const completedAnimes = animes.filter(a => a.estado === 'completado');

  const handleSelect = async (id) => {
    setError('');
    setSelecting(true);
    try {
      const ok = await onSelect(id);
      if (ok === false) setError('No se pudo seleccionar el anime');
    } catch (err) {
      setError(err.message || 'No se pudo seleccionar el anime');
    } finally {
      setSelecting(false);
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
      margin: '0 1rem',
      maxHeight: '24rem',
      overflowY: 'auto'
    },
    title: {
      fontSize: '1.5rem',
      fontWeight: 'bold',
      marginBottom: '1rem',
      color: 'var(--text-strong)'
    },
    emptyMessage: {
      color: 'var(--text-subtle)',
      textAlign: 'center',
      padding: '2rem 0'
    },
    animeList: {
      display: 'flex',
      flexDirection: 'column',
      gap: '0.5rem'
    },
    animeButton: {
      width: '100%',
      textAlign: 'left',
      padding: '0.75rem',
      border: '1px solid var(--border-strong)',
      borderRadius: '0.5rem',
      background: 'var(--surface)',
      cursor: 'pointer',
      transition: 'all 0.2s'
    },
    animeName: {
      fontWeight: '600',
      color: 'var(--text)',
      marginBottom: '0.25rem'
    },
    animeType: {
      fontSize: '0.875rem',
      color: 'var(--text-subtle)'
    },
    closeButton: {
      width: '100%',
      marginTop: '1rem',
      background: 'var(--surface-2)',
      color: 'var(--text)',
      padding: '0.5rem 1rem',
      borderRadius: '0.5rem',
      border: 'none',
      cursor: 'pointer',
      fontWeight: '500',
      transition: 'background-color 0.2s'
    }
  };

  return (
    <div style={styles.overlay} onClick={onClose}>
      <div
        style={styles.modal}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <h2 id={titleId} style={styles.title}>Seleccionar Anime Completado</h2>

        {error && (
          <div role="alert" style={{ color: 'var(--danger)', fontSize: '0.85rem', marginBottom: '0.75rem' }}>
            {error}
          </div>
        )}

        {completedAnimes.length === 0 ? (
          <p style={styles.emptyMessage}>
            No tienes animes completados aún
          </p>
        ) : (
          <div style={styles.animeList}>
            {completedAnimes.map(anime => (
              <button
                key={anime.id}
                onClick={() => handleSelect(anime.id)}
                disabled={selecting}
                style={{ ...styles.animeButton, opacity: selecting ? 0.6 : 1 }}
                onMouseOver={(e) => {
                  e.currentTarget.style.background = 'var(--surface-2)';
                  e.currentTarget.style.borderColor = 'var(--primary)';
                }}
                onMouseOut={(e) => {
                  e.currentTarget.style.background = 'var(--surface)';
                  e.currentTarget.style.borderColor = 'var(--border-strong)';
                }}
              >
                <div style={styles.animeName}>{anime.nombre}</div>
                <div style={styles.animeType}>{anime.tipo}</div>
              </button>
            ))}
          </div>
        )}

        <button
          onClick={onClose}
          style={styles.closeButton}
          aria-label="Cancelar"
          onMouseOver={(e) => e.target.style.background = 'var(--border-strong)'}
          onMouseOut={(e) => e.target.style.background = 'var(--surface-2)'}
        >
          Cancelar
        </button>
      </div>
    </div>
  );
};

export default SeasonModal;