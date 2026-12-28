import React from 'react';
import { TrendingUp, Award, Star, BarChart3, Layers } from 'lucide-react';
import { useI18n } from '../i18n';

const STATUS_META = [
  { key: 'viendo', labelKey: 'stats.status.viendo', className: 'is-watching' },
  { key: 'por_ver', labelKey: 'stats.status.por_ver', className: 'is-pending' },
  { key: 'completado', labelKey: 'stats.status.completado', className: 'is-completed' },
  { key: 'abandonado', labelKey: 'stats.status.abandonado', className: 'is-dropped' }
];

// ============================================
// COMPONENTE STATISTICS
// ============================================
const Statistics = ({ animes }) => {
  const { t } = useI18n();
  const total = animes.length;
  const totalEpisodes = animes.reduce((sum, a) => sum + (a.capitulos_vistos || 0), 0);
  const completedAnimes = animes.filter(a => a.estado === 'completado').length;
  const completionRate = total > 0 ? Math.round((completedAnimes / total) * 100) : 0;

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
  const maxGenreCount = topGenres.length > 0 ? topGenres[0][1] : 0;

  const avgRating = animes
    .filter(a => a.calificacion > 0)
    .reduce((sum, a, _, arr) => sum + a.calificacion / arr.length, 0)
    .toFixed(1);

  const statusCounts = STATUS_META.map((meta) => ({
    ...meta,
    label: t(meta.labelKey),
    count: animes.filter(a => a.estado === meta.key).length
  }));

  return (
    <section className="stats-dashboard">
      <div className="stats-kpi-row">
        <article className="stats-kpi">
          <span className="stats-kpi-icon is-primary"><TrendingUp size={18} /></span>
          <span className="stats-kpi-value">{totalEpisodes}</span>
          <span className="stats-kpi-label">{t('stats.episodesWatched')}</span>
        </article>
        <article className="stats-kpi">
          <span className="stats-kpi-icon is-success"><Award size={18} /></span>
          <span className="stats-kpi-value">{completedAnimes}</span>
          <span className="stats-kpi-label">{t('stats.completedOf', { total })}</span>
        </article>
        <article className="stats-kpi">
          <span className="stats-kpi-icon is-star"><Star size={18} /></span>
          <span className="stats-kpi-value">{avgRating || '0.0'}</span>
          <span className="stats-kpi-label">{t('stats.avgRating')}</span>
        </article>
      </div>

      <div className="stats-panels">
        <article className="stats-card stats-progress">
          <h3><TrendingUp size={16} /> {t('stats.progress')}</h3>
          <div className="stats-donut" style={{ '--p': completionRate }}>
            <span className="stats-donut-value">{completionRate}%</span>
          </div>
          <p className="stats-caption">
            {t('stats.completedCount', { count: total, completed: completedAnimes, total })}
          </p>
        </article>

        <article className="stats-card stats-genres">
          <h3><BarChart3 size={16} /> {t('stats.topGenres')}</h3>
          {topGenres.length > 0 ? (
            <ul className="stats-genre-list">
              {topGenres.map(([genre, count]) => (
                <li key={genre} className="stats-genre-item">
                  <span className="stats-genre-name">{genre}</span>
                  <span className="stats-bar-track">
                    <span
                      className="stats-bar-fill"
                      style={{ width: `${maxGenreCount ? (count / maxGenreCount) * 100 : 0}%` }}
                    />
                  </span>
                  <span className="stats-genre-count">{count}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="stats-empty">{t('stats.noData')}</p>
          )}
        </article>
      </div>

      <article className="stats-card stats-status">
        <h3><Layers size={16} /> {t('stats.statusDistribution')}</h3>
        <div className="stats-status-bar">
          {statusCounts.map((status) => (
            status.count > 0 ? (
              <span
                key={status.key}
                className={`stats-status-seg ${status.className}`}
                style={{ flexGrow: status.count }}
                title={`${status.label}: ${status.count}`}
              />
            ) : null
          ))}
        </div>
        <ul className="stats-status-legend">
          {statusCounts.map((status) => (
            <li key={status.key} className="stats-status-legend-item">
              <span className={`stats-status-dot ${status.className}`} />
              <span className="stats-status-label">{status.label}</span>
              <span className="stats-status-count">{status.count}</span>
            </li>
          ))}
        </ul>
      </article>
    </section>
  );
};

export default Statistics;
