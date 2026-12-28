import React, { useCallback, useEffect, useState } from 'react';
import {
  Newspaper,
  CalendarClock,
  Sparkles,
  Radio,
  Clock,
  Loader2
} from 'lucide-react';
import { animeAPI } from '../services/api';
import AnimeCover from './AnimeCover';
import { useI18n } from '../i18n';

const NewsCard = ({ item, badge, badgeVariant, airing = false }) => {
  const { t, formatDate } = useI18n();

  const schedule = airing
    ? (item.proximo_episodio?.fecha
      ? `${t('news.episode', { number: item.proximo_episodio.episodio })} · ${formatDate(item.proximo_episodio.fecha)}`
      : (item.proximo_episodio ? t('news.episode', { number: item.proximo_episodio.episodio }) : null))
    : (item.fecha_estreno ? t('news.premiere', { date: formatDate(item.fecha_estreno) }) : null);

  const meta = [item.formato, item.anio, item.episodios ? t('news.eps', { count: item.episodios }) : null]
    .filter(Boolean);

  return (
    <article className="news-card">
      <div className="news-card-cover">
        <AnimeCover src={item.imagen_url} alt="" fallbackText={t('news.noCover')} />
      </div>

      <div className="news-card-body">
        {badge && (
          <span className={`news-badge ${badgeVariant ? `news-badge-${badgeVariant}` : ''}`}>
            {badge}
          </span>
        )}

        <h3 className="news-card-title">{item.titulo}</h3>
        {item.titulo_alternativo && (
          <div className="news-card-alt">{item.titulo_alternativo}</div>
        )}

        {schedule && (
          <div className="news-card-schedule">
            <Clock size={12} /> {schedule}
          </div>
        )}

        {meta.length > 0 && <div className="news-card-meta">{meta.join(' · ')}</div>}
        {item.generos && <div className="news-card-genres">{item.generos}</div>}
        {item.descripcion && <p className="news-card-desc">{item.descripcion}</p>}
      </div>
    </article>
  );
};

const NewsRow = ({ title, icon: Icon, items, renderItem }) => {
  if (!items || items.length === 0) return null;

  return (
    <div className="news-section">
      <h3 className="news-section-title">
        <Icon size={15} /> {title}
      </h3>
      <div className="news-grid">
        {items.map((item) => renderItem(item))}
      </div>
    </div>
  );
};

const NewsFeed = () => {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await animeAPI.news();
      setData(result);
    } catch (err) {
      setError(err.message || t('news.loadError'));
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    load();
  }, [load]);

  const airing = data?.airing || [];
  const upcomingSeasons = data?.upcomingSeasons || [];
  const upcomingPremieres = data?.upcomingPremieres || [];
  const announcements = data?.announcements || [];

  const hasContent = [airing, upcomingSeasons, upcomingPremieres, announcements]
    .some((list) => list.length > 0);

  return (
    <section className="news-feed" aria-label={t('news.aria')}>
      <div className="news-feed-head">
        <h2 className="news-feed-title">
          <Newspaper size={16} /> {t('news.title')}
        </h2>
        <span className="news-feed-subtitle">
          {t('news.subtitle')}
        </span>
      </div>

      {loading && (
        <div className="news-grid" aria-busy="true">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="news-card news-card-skeleton">
              <div className="news-card-cover" />
              <div className="news-card-body">
                <span className="news-skeleton-line news-skeleton-line-title" />
                <span className="news-skeleton-line" />
                <span className="news-skeleton-line news-skeleton-line-short" />
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && error && (
        <div role="alert" className="dashboard-alert form-error">
          <span>{error}</span>
          <button type="button" onClick={load} className="btn btn-ghost retry-btn">
            <Loader2 size={14} className="spin" /> {t('common.retry')}
          </button>
        </div>
      )}

      {!loading && !error && !hasContent && (
        <div className="list-empty">{t('news.empty')}</div>
      )}

      {!loading && !error && hasContent && (
        <>
          <NewsRow
            title={t('news.sections.airing')}
            icon={Radio}
            items={airing}
            renderItem={(item) => (
              <NewsCard
                key={item.external_id}
                item={item}
                airing
                badge={t('news.badges.airing')}
                badgeVariant="airing"
              />
            )}
          />

          <NewsRow
            title={t('news.sections.seasons')}
            icon={CalendarClock}
            items={upcomingSeasons}
            renderItem={(item) => (
              <NewsCard
                key={item.external_id}
                item={item}
                badge={t('news.badges.season')}
                badgeVariant="season"
              />
            )}
          />

          <NewsRow
            title={t('news.sections.premieres')}
            icon={Sparkles}
            items={upcomingPremieres}
            renderItem={(item) => (
              <NewsCard
                key={item.external_id}
                item={item}
                badge={t('news.badges.premiere')}
                badgeVariant="premiere"
              />
            )}
          />

          <NewsRow
            title={t('news.sections.announcements')}
            icon={Newspaper}
            items={announcements}
            renderItem={(item) => (
              <NewsCard
                key={item.external_id}
                item={item}
                badge={item.origen ? t('news.badges.origin', { origin: item.origen }) : t('news.badges.announcement')}
                badgeVariant="announcement"
              />
            )}
          />
        </>
      )}
    </section>
  );
};

export default NewsFeed;
