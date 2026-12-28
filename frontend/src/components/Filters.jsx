import React, { useState } from 'react';
import { Filter, Search, X } from 'lucide-react';
import { useI18n } from '../i18n';

// ============================================
// COMPONENTE FILTERS
// ============================================
const Filters = ({ filters, setFilters, isMobile = false }) => {
  const { t } = useI18n();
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
    searchWrapper: {
      position: 'relative',
      display: 'flex',
      alignItems: 'center'
    },
    searchIcon: {
      position: 'absolute',
      left: isMobile ? '0.55rem' : '0.6rem',
      color: 'var(--text-subtle)',
      pointerEvents: 'none'
    },
    searchInput: {
      width: '100%',
      padding: isMobile ? '0.45rem 2rem 0.45rem 1.85rem' : '0.5rem 2.2rem 0.5rem 2.1rem',
      border: '1px solid var(--border)',
      borderRadius: '0.375rem',
      fontSize: isMobile ? '0.85rem' : '0.875rem',
      background: 'var(--sunken)',
      color: 'var(--text)'
    },
    clearSearch: {
      position: 'absolute',
      right: '0.35rem',
      display: 'flex',
      alignItems: 'center',
      background: 'transparent',
      border: 'none',
      cursor: 'pointer',
      color: 'var(--text-muted)',
      padding: '0.2rem'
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
          {t('filters.title')}
        </div>
        <button
          onClick={() => setShowFilters(!showFilters)}
          style={styles.toggleButton}
          aria-expanded={showFilters}
          aria-controls="filters-panel"
          onMouseOver={(e) => e.target.style.background = 'var(--border-strong)'}
          onMouseOut={(e) => e.target.style.background = 'var(--surface-2)'}
        >
          {showFilters ? t('filters.hide') : t('filters.show')}
        </button>
      </div>

      {showFilters && (
        <div id="filters-panel" style={styles.filtersGrid}>
          <div style={{ ...styles.filterGroup, gridColumn: '1 / -1' }}>
            <label htmlFor="filter-search" style={styles.label}>{t('filters.search')}</label>
            <div style={styles.searchWrapper}>
              <Search size={isMobile ? 15 : 16} style={styles.searchIcon} aria-hidden="true" />
              <input
                id="filter-search"
                type="search"
                value={filters.search || ''}
                onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                placeholder={t('filters.searchPlaceholder')}
                aria-label={t('filters.searchAria')}
                autoComplete="off"
                maxLength={100}
                style={styles.searchInput}
              />
              {filters.search ? (
                <button
                  type="button"
                  onClick={() => setFilters({ ...filters, search: '' })}
                  style={styles.clearSearch}
                  aria-label={t('filters.clearSearch')}
                  title={t('filters.clearSearch')}
                >
                  <X size={isMobile ? 14 : 16} />
                </button>
              ) : null}
            </div>
          </div>

          <div style={styles.filterGroup}>
            <label htmlFor="filter-rating" style={styles.label}>{t('filters.rating')}</label>
            <select
              id="filter-rating"
              value={filters.rating}
              onChange={(e) => setFilters({ ...filters, rating: e.target.value })}
              style={styles.select}
            >
              <option value="">{t('filters.all')}</option>
              <option value="5">{t('filters.stars', { count: 5 })}</option>
              <option value="4">{t('filters.stars', { count: 4 })}</option>
              <option value="3">{t('filters.stars', { count: 3 })}</option>
              <option value="2">{t('filters.stars', { count: 2 })}</option>
              <option value="1">{t('filters.stars', { count: 1 })}</option>
            </select>
          </div>

          <div style={styles.filterGroup}>
            <label htmlFor="filter-sort" style={styles.label}>{t('filters.sort')}</label>
            <select
              id="filter-sort"
              value={filters.sortBy}
              onChange={(e) => setFilters({ ...filters, sortBy: e.target.value })}
              style={styles.select}
            >
              <option value="updated">{t('filters.sortRecent')}</option>
              <option value="name-asc">A → Z</option>
              <option value="name-desc">Z → A</option>
              <option value="episodes-desc">{t('filters.sortEpisodesDesc')}</option>
              <option value="episodes-asc">{t('filters.sortEpisodesAsc')}</option>
              <option value="rating-desc">{t('filters.sortRatingDesc')}</option>
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-end' }}>
            <button
              onClick={() => setFilters({ rating: '', sortBy: 'updated', search: '' })}
              style={styles.clearButton}
              onMouseOver={(e) => e.target.style.background = 'var(--danger-hover)'}
              onMouseOut={(e) => e.target.style.background = 'var(--danger)'}
            >
              {t('filters.clear')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Filters;