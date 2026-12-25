import React, { useState } from 'react';
import { Filter } from 'lucide-react';

// ============================================
// COMPONENTE FILTERS
// ============================================
const Filters = ({ filters, setFilters, animeTypes, isMobile = false }) => {
  const [showFilters, setShowFilters] = useState(false);

  const styles = {
    container: {
      background: 'var(--surface)',
      borderRadius: '0.75rem',
      padding: isMobile ? '0.7rem 0.75rem' : '1rem',
      marginBottom: isMobile ? '1rem' : '1.5rem',
      border: '1px solid var(--border)'
    },
    header: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: showFilters ? (isMobile ? '0.75rem' : '1rem') : '0'
    },
    title: {
      display: 'flex',
      alignItems: 'center',
      gap: '0.5rem',
      fontWeight: '600',
      color: 'var(--text)',
      fontSize: isMobile ? '0.85rem' : '0.95rem'
    },
    toggleButton: {
      background: 'var(--surface-2)',
      border: 'none',
      borderRadius: '0.375rem',
      padding: isMobile ? '0.4rem 0.75rem' : '0.5rem 1rem',
      cursor: 'pointer',
      fontSize: isMobile ? '0.78rem' : '0.875rem',
      fontWeight: '500',
      color: 'var(--text)',
      transition: 'background-color 0.2s'
    },
    filtersGrid: {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
      gap: isMobile ? '0.65rem' : '1rem'
    },
    filterGroup: {
      display: 'flex',
      flexDirection: 'column',
      gap: isMobile ? '0.35rem' : '0.5rem'
    },
    label: {
      fontSize: isMobile ? '0.78rem' : '0.875rem',
      fontWeight: '500',
      color: 'var(--text-muted)'
    },
    select: {
      width: '100%',
      padding: '0.5rem',
      border: '1px solid var(--border)',
      borderRadius: '0.375rem',
      fontSize: isMobile ? '0.85rem' : '0.875rem',
      background: 'var(--sunken)',
      color: 'var(--text)'
    },
    clearButton: {
      background: 'var(--danger)',
      color: 'var(--on-primary)',
      border: 'none',
      borderRadius: '0.375rem',
      padding: isMobile ? '0.4rem 0.75rem' : '0.5rem 1rem',
      cursor: 'pointer',
      fontSize: isMobile ? '0.78rem' : '0.875rem',
      fontWeight: '500',
      transition: 'background-color 0.2s'
    }
  };

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <div style={styles.title}>
          <Filter size={isMobile ? 17 : 20} />
          Filtros
        </div>
        <button
          onClick={() => setShowFilters(!showFilters)}
          style={styles.toggleButton}
          aria-expanded={showFilters}
          aria-controls="filters-panel"
          onMouseOver={(e) => e.target.style.background = 'var(--border-strong)'}
          onMouseOut={(e) => e.target.style.background = 'var(--surface-2)'}
        >
          {showFilters ? 'Ocultar' : 'Mostrar'}
        </button>
      </div>

      {showFilters && (
        <div id="filters-panel" style={styles.filtersGrid}>
          <div style={styles.filterGroup}>
            <label htmlFor="filter-tipo" style={styles.label}>Tipo</label>
            <select
              id="filter-tipo"
              value={filters.tipo}
              onChange={(e) => setFilters({ ...filters, tipo: e.target.value })}
              style={styles.select}
            >
              <option value="">Todos</option>
              {animeTypes.map(type => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
          </div>

          <div style={styles.filterGroup}>
            <label htmlFor="filter-rating" style={styles.label}>Calificación</label>
            <select
              id="filter-rating"
              value={filters.rating}
              onChange={(e) => setFilters({ ...filters, rating: e.target.value })}
              style={styles.select}
            >
              <option value="">Todas</option>
              <option value="5">⭐ 5 estrellas</option>
              <option value="4">⭐ 4 estrellas</option>
              <option value="3">⭐ 3 estrellas</option>
              <option value="2">⭐ 2 estrellas</option>
              <option value="1">⭐ 1 estrella</option>
            </select>
          </div>

          <div style={styles.filterGroup}>
            <label htmlFor="filter-sort" style={styles.label}>Ordenar</label>
            <select
              id="filter-sort"
              value={filters.sortBy}
              onChange={(e) => setFilters({ ...filters, sortBy: e.target.value })}
              style={styles.select}
            >
              <option value="updated">Reciente</option>
              <option value="name-asc">A → Z</option>
              <option value="name-desc">Z → A</option>
              <option value="episodes-desc">Más episodios</option>
              <option value="episodes-asc">Menos episodios</option>
              <option value="rating-desc">Mayor rating</option>
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-end' }}>
            <button
              onClick={() => setFilters({ tipo: '', rating: '', sortBy: 'updated' })}
              style={styles.clearButton}
              onMouseOver={(e) => e.target.style.background = 'var(--danger-hover)'}
              onMouseOut={(e) => e.target.style.background = 'var(--danger)'}
            >
              Limpiar
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Filters;