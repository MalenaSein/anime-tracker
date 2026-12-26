import React from 'react';
import { TrendingUp, Award, Star, BarChart3 } from 'lucide-react';

// ============================================
// COMPONENTE STATISTICS
// ============================================
const Statistics = ({ animes }) => {
  const totalEpisodes = animes.reduce((sum, a) => sum + (a.capitulos_vistos || 0), 0);
  const completedAnimes = animes.filter(a => a.estado === 'completado').length;
  
  const genreStats = animes.reduce((acc, anime) => {
    (anime.generos || '')
      .split(',')
      .map((genero) => genero.trim())
      .filter(Boolean)
      .forEach((genero) => {
        acc[genero] = (acc[genero] || 0) + 1;
      });
    return acc;
  }, {});

  const topGenres = Object.entries(genreStats)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  const avgRating = animes
    .filter(a => a.calificacion > 0)
    .reduce((sum, a, _, arr) => sum + a.calificacion / arr.length, 0)
    .toFixed(1);

  const styles = {
    container: {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
      gap: '1.5rem',
      marginBottom: '2rem'
    },
    card: {
      background: 'var(--surface)',
      borderRadius: '0.75rem',
      padding: '1.5rem',
      border: '1px solid var(--border)'
    },
    cardHeader: {
      display: 'flex',
      alignItems: 'center',
      gap: '0.75rem',
      marginBottom: '1rem'
    },
    cardTitle: {
      fontSize: '0.95rem',
      fontWeight: '500',
      color: 'var(--text-muted)'
    },
    statNumber: {
      fontSize: '2.5rem',
      fontWeight: '700',
      color: 'var(--text-strong)',
      lineHeight: 1
    },
    statLabel: {
      fontSize: '0.875rem',
      color: 'var(--text-subtle)',
      marginTop: '0.5rem'
    },
    typeList: {
      display: 'flex',
      flexDirection: 'column',
      gap: '0.75rem'
    },
    typeItem: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center'
    },
    typeName: {
      fontSize: '0.875rem',
      color: 'var(--text)'
    },
    typeCount: {
      background: 'var(--surface-2)',
      color: 'var(--primary)',
      padding: '0.25rem 0.75rem',
      borderRadius: '1rem',
      fontSize: '0.875rem',
      fontWeight: '600'
    }
  };

  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <div style={styles.cardHeader}>
          <TrendingUp size={24} style={{ color: 'var(--primary)' }} />
          <span style={styles.cardTitle}>Episodios Totales</span>
        </div>
        <div style={styles.statNumber}>{totalEpisodes}</div>
        <div style={styles.statLabel}>episodios vistos</div>
      </div>

      <div style={styles.card}>
        <div style={styles.cardHeader}>
          <Award size={24} style={{ color: 'var(--success)' }} />
          <span style={styles.cardTitle}>Completados</span>
        </div>
        <div style={styles.statNumber}>{completedAnimes}</div>
        <div style={styles.statLabel}>de {animes.length} totales</div>
      </div>

      <div style={styles.card}>
        <div style={styles.cardHeader}>
          <Star size={24} style={{ color: 'var(--star)' }} />
          <span style={styles.cardTitle}>Rating Promedio</span>
        </div>
        <div style={styles.statNumber}>{avgRating || '0.0'}</div>
        <div style={styles.statLabel}>⭐ de 5 estrellas</div>
      </div>

      <div style={styles.card}>
        <div style={styles.cardHeader}>
          <BarChart3 size={24} style={{ color: 'var(--primary)' }} />
          <span style={styles.cardTitle}>Top Géneros</span>
        </div>
        <div style={styles.typeList}>
          {topGenres.length > 0 ? topGenres.map(([genre, count]) => (
            <div key={genre} style={styles.typeItem}>
              <span style={styles.typeName}>{genre}</span>
              <span style={styles.typeCount}>{count}</span>
            </div>
          )) : (
            <span style={{ color: 'var(--text-subtle)', fontSize: '0.875rem' }}>
              Sin datos
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

export default Statistics;