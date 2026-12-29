import React, { useEffect, useRef, useState } from 'react';
import { X, Star, Tv, Trash2, ExternalLink, Loader2, Save } from 'lucide-react';
import { ratingAPI, streamingAPI, animeAPI } from '../services/api';
import AnimeCover from './AnimeCover';
import useModal from '../hooks/useModal';
import { useI18n } from '../i18n';

const StarsInput = ({ value, onChange, disabled = false, label }) => {
  const { t } = useI18n();
  return (
    <div className="rating-stars" role="group" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          disabled={disabled}
          onClick={() => onChange(n)}
          aria-label={t('details.stars', { count: n })}
          className={`rating-star-btn ${n <= value ? 'is-active' : ''}`}
        >
          <Star size={22} style={{ fill: n <= value ? 'var(--star)' : 'none' }} />
        </button>
      ))}
    </div>
  );
};

const STATUS_KEYS = {
  viendo: 'details.status.viendo',
  por_ver: 'details.status.por_ver',
  completado: 'details.status.completado',
  abandonado: 'details.status.abandonado'
};

const AnimeDetailsModal = ({ anime, onClose }) => {
  const { t, formatDate: formatLocaleDate } = useI18n();
  const [services, setServices] = useState([]);
  const [streaming, setStreaming] = useState(null);
  const [serviceId, setServiceId] = useState('');
  const [url, setUrl] = useState('');
  const [ratings, setRatings] = useState([]);
  const [nota, setNota] = useState(anime.nota || '');
  const [temporada, setTemporada] = useState(1);
  const [episodio, setEpisodio] = useState('');
  const [seasonRating, setSeasonRating] = useState(0);
  const [episodeRating, setEpisodeRating] = useState(0);
  const [loading, setLoading] = useState(true);
  const [savingStreaming, setSavingStreaming] = useState(false);
  const [savingRating, setSavingRating] = useState(false);
  const [savingNota, setSavingNota] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const flashTimerRef = useRef(null);

  const formatDate = (value) => {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return formatLocaleDate(date, { day: '2-digit', month: 'short', year: 'numeric' });
  };

  useEffect(() => () => window.clearTimeout(flashTimerRef.current), []);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const [serviceList, currentStreaming, ratingData] = await Promise.all([
          streamingAPI.getServices(),
          streamingAPI.get(anime.id),
          ratingAPI.getAll(anime.id)
        ]);
        if (cancelled) return;
        setServices(serviceList);
        setStreaming(currentStreaming);
        setRatings(ratingData.ratings || []);
        if (currentStreaming) {
          setServiceId(String(currentStreaming.service_id));
          setUrl(currentStreaming.url);
        }
      } catch (err) {
        if (!cancelled) setError(err.message || t('details.loadError'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => { cancelled = true; };
  }, [anime.id, t]);

  const containerRef = useModal(onClose);

  const flashMessage = (text) => {
    setMessage(text);
    window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setMessage(''), 2500);
  };

  const handleSaveStreaming = async () => {
    setError('');
    const selectedService = Number(serviceId);
    if (!selectedService) {
      setError(t('details.chooseServiceError'));
      return;
    }
    const trimmedUrl = url.trim();
    if (trimmedUrl) {
      try {
        const parsed = new URL(trimmedUrl);
        if (parsed.protocol !== 'https:') throw new Error();
      } catch {
        setError(t('details.urlError'));
        return;
      }
    }

    setSavingStreaming(true);
    try {
      const saved = await streamingAPI.set(anime.id, {
        service_id: selectedService,
        url: trimmedUrl
      });
      setStreaming(saved);
      flashMessage(t('details.streamingSaved'));
    } catch (err) {
      setError(err.message || t('details.saveStreamingError'));
    } finally {
      setSavingStreaming(false);
    }
  };

  const handleRemoveStreaming = async () => {
    setError('');
    setSavingStreaming(true);
    try {
      await streamingAPI.remove(anime.id);
      setStreaming(null);
      setServiceId('');
      setUrl('');
      flashMessage(t('details.streamingRemoved'));
    } catch (err) {
      setError(err.message || t('details.removeStreamingError'));
    } finally {
      setSavingStreaming(false);
    }
  };

  const applyRatings = (data) => {
    setRatings(data.ratings || []);
  };

  const handleSaveSeasonRating = async () => {
    setError('');
    const seasonNumber = Number(temporada);
    if (!Number.isInteger(seasonNumber) || seasonNumber < 1) {
      setError(t('details.invalidSeason'));
      return;
    }
    if (seasonRating < 1 || seasonRating > 5) {
      setError(t('details.invalidRating'));
      return;
    }
    setSavingRating(true);
    try {
      const data = await ratingAPI.set(anime.id, {
        temporada: seasonNumber,
        episodio: 0,
        calificacion: seasonRating
      });
      applyRatings(data);
      flashMessage(t('details.seasonRated'));
    } catch (err) {
      setError(err.message || t('details.ratingSavedError'));
    } finally {
      setSavingRating(false);
    }
  };

  const handleSaveEpisodeRating = async () => {
    setError('');
    const seasonNumber = Number(temporada);
    const episodeNumber = Number(episodio);
    if (!Number.isInteger(seasonNumber) || seasonNumber < 1) {
      setError(t('details.invalidSeason'));
      return;
    }
    if (!Number.isInteger(episodeNumber) || episodeNumber < 1) {
      setError(t('details.invalidEpisode'));
      return;
    }
    if (episodeRating < 1 || episodeRating > 5) {
      setError(t('details.invalidRating'));
      return;
    }
    setSavingRating(true);
    try {
      const data = await ratingAPI.set(anime.id, {
        temporada: seasonNumber,
        episodio: episodeNumber,
        calificacion: episodeRating
      });
      applyRatings(data);
      flashMessage(t('details.episodeRated'));
    } catch (err) {
      setError(err.message || t('details.ratingSavedError'));
    } finally {
      setSavingRating(false);
    }
  };

  const handleDeleteRating = async (seasonNumber, episodeNumber = 0) => {
    setError('');
    setSavingRating(true);
    try {
      const data = await ratingAPI.remove(anime.id, seasonNumber, episodeNumber);
      applyRatings(data);
      flashMessage(t('details.ratingDeleted'));
    } catch (err) {
      setError(err.message || t('details.ratingDeleteError'));
    } finally {
      setSavingRating(false);
    }
  };

  const handleSaveNota = async () => {
    setError('');
    setSavingNota(true);
    try {
      await animeAPI.update(anime.id, { nota: nota.trim() || null });
      flashMessage(t('details.noteSaved'));
    } catch (err) {
      setError(err.message || t('details.noteSaveError'));
    } finally {
      setSavingNota(false);
    }
  };

  const streamingOpenUrl = streaming ? (streaming.url || streaming.url_home || '') : '';

  return (
    <div className="anime-details-overlay" onClick={onClose}>
      <div
        className="anime-details-modal"
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-label={t('details.aria', { anime: anime.nombre })}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="anime-details-head">
          <div>
            <h3 className="anime-details-title">{anime.nombre}</h3>
            <p className="anime-details-subtitle">{t('details.subtitle')}</p>
          </div>
          <button type="button" className="anime-details-close" onClick={onClose} aria-label={t('common.close')}>
            <X size={18} />
          </button>
        </div>

        {loading ? (
          <div className="anime-details-loading">
            <Loader2 size={20} className="spin" /> {t('common.loading')}
          </div>
        ) : (
          <>
            {error && <div className="anime-details-error" role="alert">{error}</div>}
            {message && <div className="anime-details-message" role="status">{message}</div>}

            <section className="anime-details-info" aria-label={t('details.infoAria')}>
              <AnimeCover
                src={anime.imagen_url}
                alt={anime.nombre}
                className="anime-details-info-cover"
              />
              <div className="anime-details-info-body">
                <div className="anime-details-info-grid">
                  <div>
                    <span className="anime-details-info-label">{t('details.statusLabel')}</span>
                    <strong>{STATUS_KEYS[anime.estado] ? t(STATUS_KEYS[anime.estado]) : (anime.estado || '—')}</strong>
                  </div>
                  <div>
                    <span className="anime-details-info-label">{t('details.episodesWatched')}</span>
                    <strong>{anime.capitulos_vistos ?? 0}</strong>
                  </div>
                  <div>
                    <span className="anime-details-info-label">{t('details.generalRating')}</span>
                    <strong>{anime.calificacion > 0 ? `${anime.calificacion} / 5 ★` : t('details.unrated')}</strong>
                  </div>
                </div>
                {anime.generos && (
                  <p className="anime-details-info-text"><strong>{t('details.genres')}</strong> {anime.generos}</p>
                )}
                <p className="anime-details-info-text">
                  {t('details.addedUpdated', { added: formatDate(anime.created_at), updated: formatDate(anime.updated_at) })}
                </p>
                {streaming && (
                  <p className="anime-details-info-text">
                    <strong>{t('details.streaming')}</strong> {streaming.service_nombre}
                    {streamingOpenUrl && (
                      <>
                        {' · '}
                        <a href={streamingOpenUrl} target="_blank" rel="noopener noreferrer" className="anime-details-info-link">
                          {t('details.openLink')} <ExternalLink size={12} />
                        </a>
                      </>
                    )}
                  </p>
                )}
              </div>
            </section>

            <section className="anime-details-section">
              <h4><Tv size={16} /> {t('details.whereWatching')}</h4>
              <div className="anime-details-row">
                <select
                  value={serviceId}
                  onChange={(event) => setServiceId(event.target.value)}
                  className="anime-details-select"
                  aria-label={t('details.serviceAria')}
                >
                  <option value="">{t('details.chooseService')}</option>
                  {services.map((service) => (
                    <option key={service.id} value={service.id}>{service.nombre}</option>
                  ))}
                </select>
                <input
                  type="url"
                  value={url}
                  onChange={(event) => setUrl(event.target.value)}
                  className="anime-details-input"
                  placeholder="https://..."
                  aria-label={t('details.urlAria')}
                />
              </div>
              <div className="anime-details-actions">
                <button
                  type="button"
                  className="btn-details-primary"
                  onClick={handleSaveStreaming}
                  disabled={savingStreaming}
                >
                  <Save size={14} /> {t('common.save')}
                </button>
                {streaming && (
                  <>
                    {streamingOpenUrl && (
                      <a
                        href={streamingOpenUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-details-secondary"
                      >
                        <ExternalLink size={14} /> {t('details.open')}
                      </a>
                    )}
                    <button
                      type="button"
                      className="btn-details-danger"
                      onClick={handleRemoveStreaming}
                      disabled={savingStreaming}
                    >
                      <Trash2 size={14} /> {t('details.remove')}
                    </button>
                  </>
                )}
              </div>
            </section>

            <section className="anime-details-section">
              <h4><Star size={16} /> {t('details.seasonRating')}</h4>
              <div className="anime-details-row">
                <input
                  type="number"
                  min="1"
                  value={temporada}
                  onChange={(event) => setTemporada(event.target.value)}
                  className="anime-details-number"
                  aria-label={t('details.seasonNumberAria')}
                />
                <StarsInput
                  value={seasonRating}
                  onChange={setSeasonRating}
                  disabled={savingRating}
                  label={t('details.seasonRatingAria')}
                />
                <button
                  type="button"
                  className="btn-details-primary"
                  onClick={handleSaveSeasonRating}
                  disabled={savingRating}
                >
                  {t('common.save')}
                </button>
              </div>
            </section>

            <section className="anime-details-section">
              <h4><Star size={16} /> {t('details.episodeRating')}</h4>
              <div className="anime-details-row">
                <input
                  type="number"
                  min="1"
                  value={episodio}
                  onChange={(event) => setEpisodio(event.target.value)}
                  className="anime-details-number"
                  placeholder="Ep."
                  aria-label={t('details.episodeNumberAria')}
                />
                <StarsInput
                  value={episodeRating}
                  onChange={setEpisodeRating}
                  disabled={savingRating}
                  label={t('details.episodeRatingAria')}
                />
                <button
                  type="button"
                  className="btn-details-primary"
                  onClick={handleSaveEpisodeRating}
                  disabled={savingRating}
                >
                  Guardar
                </button>
              </div>
            </section>

            <section className="anime-details-section">
              <h4>{t('details.yourRatings')}</h4>
              {ratings.length === 0 ? (
                <p className="anime-details-empty">{t('details.noRatings')}</p>
              ) : (
                <ul className="ratings-list">
                  {ratings.map((season) => (
                    <li key={season.temporada} className="ratings-season">
                      <div className="ratings-season-head">
                        <span>{t('details.season', { number: season.temporada })}</span>
                        {season.calificacion ? (
                          <span className="ratings-season-score">
                            {season.calificacion} ★
                            <button
                              type="button"
                              className="rating-delete-btn"
                              onClick={() => handleDeleteRating(season.temporada, 0)}
                              disabled={savingRating}
                              aria-label={t('details.removeSeasonRating', { number: season.temporada })}
                            >
                              <X size={12} />
                            </button>
                          </span>
                        ) : (
                          <span className="ratings-season-score muted">{t('details.noSeasonScore')}</span>
                        )}
                      </div>
                      {season.episodes.length > 0 && (
                        <div className="ratings-episodes">
                          {season.episodes.map((ep) => (
                            <span key={ep.episodio} className="ratings-episode-chip">
                              {t('details.episodeChip', { number: ep.episodio, rating: ep.calificacion })}
                              <button
                                type="button"
                                className="rating-delete-btn"
                                onClick={() => handleDeleteRating(season.temporada, ep.episodio)}
                                disabled={savingRating}
                                aria-label={t('details.removeEpisodeRating', { number: ep.episodio })}
                              >
                                <X size={12} />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="anime-details-section">
              <h4><Save size={16} /> {t('details.yourNote')}</h4>
              <div className="anime-details-row">
                <textarea
                  value={nota}
                  onChange={(event) => setNota(event.target.value)}
                  className="anime-details-textarea"
                  placeholder={t('details.notePlaceholder')}
                  aria-label={t('details.noteAria')}
                  maxLength={2000}
                />
                <button
                  type="button"
                  className="btn-details-primary"
                  onClick={handleSaveNota}
                  disabled={savingNota}
                >
                  {savingNota ? t('common.saving') : t('details.saveNote')}
                </button>
                {nota.trim().length > 0 && (
                  <button
                    type="button"
                    className="btn-details-danger"
                    onClick={() => { setNota(''); handleSaveNota(); }}
                    disabled={savingNota}
                    aria-label={t('details.deleteNote')}
                  >
                    <Trash2 size={13} /> {t('details.delete')}
                  </button>
                )}
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
};

export default AnimeDetailsModal;
