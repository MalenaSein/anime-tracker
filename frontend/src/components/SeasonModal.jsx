import React from 'react';
const SeasonModal = ({ show, onClose, animes, onSelect }) => {
  if (!show) return null;

  const completedAnimes = animes.filter(a => a.estado === 'completado');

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
      <div style={styles.modal} onClick={(e) => e.stopPropagation()}>
        <h2 style={styles.title}>Seleccionar Anime Completado</h2>
        
        {completedAnimes.length === 0 ? (
          <p style={styles.emptyMessage}>
            No tienes animes completados aún
          </p>
        ) : (
          <div style={styles.animeList}>
            {completedAnimes.map(anime => (
              <button
                key={anime.id}
                onClick={() => onSelect(anime.id)}
                style={styles.animeButton}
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