import React, { useCallback, useEffect, useState } from 'react';
import {
  Newspaper,
  CalendarClock,
  Sparkles,
  Radio,
  Clock,
  ExternalLink,
  Loader2
} from 'lucide-react';
import { animeAPI } from '../services/api';
import AnimeCover from './AnimeCover';

// Formatea fechas ISO ("2026-04-05T...") o parciales ("2026-04", "2026").
const formatDate = (value) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });
};

const NewsCard = ({ item, badge, badgeVariant, airing = false }) => {
  const schedule = airing
    ? (item.proximo_episodio?.fecha
      ? `Ep. ${item.proximo_episodio.episodio} · ${formatDate(item.proximo_episodio.fecha)}`
      : (item.proximo_episodio ? `Ep. ${item.proximo_episodio.episodio}` : null))
    : (item.fecha_estreno ? `Estreno: ${formatDate(item.fecha_estreno)}` : null);

  const meta = [item.formato, item.anio, item.episodios ? `${item.episodios} eps` : null]
    .filter(Boolean);

  return (
    <article className="news-card">
      <div className="news-card-cover">
        <AnimeCover src={item.imagen_url} alt="" fallbackText="Sin portada" />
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

        {item.url && (
          <a
            className="news-card-link"
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            {item.fuente ? `Ver en ${item.fuente}` : 'Ver más'}
            <ExternalLink size={12} />
          </a>
        )}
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
      setError(err.message || 'No se pudieron cargar las novedades.');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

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
    <section className="news-feed" aria-label="Novedades de anime">
      <div className="news-feed-head">
        <h2 className="news-feed-title">
          <Newspaper size={16} /> Novedades
        </h2>
        <span className="news-feed-subtitle">
          Animes en emisión, próximos estrenos y anuncios del mundo del anime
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
            <Loader2 size={14} className="spin" /> Reintentar
          </button>
        </div>
      )}

      {!loading && !error && !hasContent && (
        <div className="list-empty">No hay novedades disponibles por ahora.</div>
      )}

      {!loading && !error && hasContent && (
        <>
          <NewsRow
            title="En emisión ahora"
            icon={Radio}
            items={airing}
            renderItem={(item) => (
              <NewsCard
                key={item.external_id}
                item={item}
                airing
                badge="En emisión"
                badgeVariant="airing"
              />
            )}
          />

          <NewsRow
            title="Próximas temporadas"
            icon={CalendarClock}
            items={upcomingSeasons}
            renderItem={(item) => (
              <NewsCard
                key={item.external_id}
                item={item}
                badge="Nueva temporada"
                badgeVariant="season"
              />
            )}
          />

          <NewsRow
            title="Próximos estrenos"
            icon={Sparkles}
            items={upcomingPremieres}
            renderItem={(item) => (
              <NewsCard
                key={item.external_id}
                item={item}
                badge="Próximo estreno"
                badgeVariant="premiere"
              />
            )}
          />

          <NewsRow
            title="Anuncios importantes"
            icon={Newspaper}
            items={announcements}
            renderItem={(item) => (
              <NewsCard
                key={item.external_id}
                item={item}
                badge={item.origen ? `Origen: ${item.origen}` : 'Anuncio'}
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
