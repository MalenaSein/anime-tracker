import React, { useEffect, useRef, useState } from 'react';
import { X, Star, Tv, Trash2, ExternalLink, Loader2, Save } from 'lucide-react';
import { ratingAPI, streamingAPI, animeAPI } from '../services/api';

const StarsInput = ({ value, onChange, disabled = false, label }) => (
  <div className="rating-stars" role="group" aria-label={label}>
    {[1, 2, 3, 4, 5].map((n) => (
      <button
        key={n}
        type="button"
        disabled={disabled}
        onClick={() => onChange(n)}
        aria-label={`${n} estrella${n === 1 ? '' : 's'}`}
        className={`rating-star-btn ${n <= value ? 'is-active' : ''}`}
      >
        <Star size={22} style={{ fill: n <= value ? 'var(--star)' : 'none' }} />
      </button>
    ))}
  </div>
);

const STATUS_LABELS = {
  viendo: 'Viendo',
  por_ver: 'Por ver',
  completado: 'Completado',
  abandonado: 'Abandonado'
};

const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' });
};

const AnimeDetailsModal = ({ anime, onClose }) => {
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
        if (!cancelled) setError(err.message || 'No se pudo cargar el detalle');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => { cancelled = true; };
  }, [anime.id]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const flashMessage = (text) => {
    setMessage(text);
    window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setMessage(''), 2500);
  };

  const handleSaveStreaming = async () => {
    setError('');
    const selectedService = Number(serviceId);
    if (!selectedService) {
      setError('Elegí un servicio de streaming');
      return;
    }
    try {
      const parsed = new URL(url.trim());
      if (parsed.protocol !== 'https:') throw new Error();
    } catch {
      setError('La URL debe comenzar con https:// y ser válida');
      return;
    }

    setSavingStreaming(true);
    try {
      const saved = await streamingAPI.set(anime.id, {
        service_id: selectedService,
        url: url.trim()
      });
      setStreaming(saved);
      flashMessage('Streaming guardado');
    } catch (err) {
      setError(err.message || 'No se pudo guardar el streaming');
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
      flashMessage('Streaming eliminado');
    } catch (err) {
      setError(err.message || 'No se pudo eliminar el streaming');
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
      setError('Ingresá una temporada válida (1 o más)');
      return;
    }
    if (seasonRating < 1 || seasonRating > 5) {
      setError('Elegí una calificación de 1 a 5 estrellas');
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
      flashMessage('Temporada calificada');
    } catch (err) {
      setError(err.message || 'No se pudo guardar la calificación');
    } finally {
      setSavingRating(false);
    }
  };

  const handleSaveEpisodeRating = async () => {
    setError('');
    const seasonNumber = Number(temporada);
    const episodeNumber = Number(episodio);
    if (!Number.isInteger(seasonNumber) || seasonNumber < 1) {
      setError('Ingresá una temporada válida (1 o más)');
      return;
    }
    if (!Number.isInteger(episodeNumber) || episodeNumber < 1) {
      setError('Ingresá un episodio válido (1 o más)');
      return;
    }
    if (episodeRating < 1 || episodeRating > 5) {
      setError('Elegí una calificación de 1 a 5 estrellas');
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
      flashMessage('Episodio calificado');
    } catch (err) {
      setError(err.message || 'No se pudo guardar la calificación');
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
      flashMessage('Calificación eliminada');
    } catch (err) {
      setError(err.message || 'No se pudo eliminar la calificación');
    } finally {
      setSavingRating(false);
    }
  };

  const handleSaveNota = async () => {
    setError('');
    setSavingNota(true);
    try {
      await animeAPI.update(anime.id, { nota: nota.trim() || null });
      flashMessage('Nota guardada');
    } catch (err) {
      setError(err.message || 'No se pudo guardar la nota');
    } finally {
      setSavingNota(false);
    }
  };

  return (
    <div className="anime-details-overlay" onClick={onClose}>
      <div
        className="anime-details-modal"
        role="dialog"
        aria-modal="true"
        aria-label={`Detalles de ${anime.nombre}`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="anime-details-head">
          <div>
            <h3 className="anime-details-title">{anime.nombre}</h3>
            <p className="anime-details-subtitle">Ficha, streaming y calificaciones</p>
          </div>
          <button type="button" className="anime-details-close" onClick={onClose} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>

        {loading ? (
          <div className="anime-details-loading">
            <Loader2 size={20} className="spin" /> Cargando...
          </div>
        ) : (
          <>
            {error && <div className="anime-details-error">{error}</div>}
            {message && <div className="anime-details-message">{message}</div>}

            <section className="anime-details-info" aria-label="Ficha del anime">
              <img
                src={anime.imagen_url || 'https://placehold.co/120x170/374151/9ca3af?text=Anime'}
                alt={anime.nombre}
                className="anime-details-info-cover"
                onError={(event) => {
                  event.currentTarget.onerror = null;
                  event.currentTarget.src = 'https://placehold.co/120x170/374151/9ca3af?text=Anime';
                }}
              />
              <div className="anime-details-info-body">
                <div className="anime-details-info-grid">
                  <div>
                    <span className="anime-details-info-label">Estado</span>
                    <strong>{STATUS_LABELS[anime.estado] || anime.estado || '—'}</strong>
                  </div>
                  <div>
                    <span className="anime-details-info-label">Tipo</span>
                    <strong>{anime.tipo || '—'}</strong>
                  </div>
                  <div>
                    <span className="anime-details-info-label">Capítulos vistos</span>
                    <strong>{anime.capitulos_vistos ?? 0}</strong>
                  </div>
                  <div>
                    <span className="anime-details-info-label">Calificación general</span>
                    <strong>{anime.calificacion > 0 ? `${anime.calificacion} / 5 ★` : 'Sin calificar'}</strong>
                  </div>
                </div>
                {anime.generos && (
                  <p className="anime-details-info-text"><strong>Géneros:</strong> {anime.generos}</p>
                )}
                <p className="anime-details-info-text">
                  Agregado el {formatDate(anime.created_at)} · Última actualización {formatDate(anime.updated_at)}
                </p>
                {streaming && (
                  <p className="anime-details-info-text">
                    <strong>Streaming:</strong> {streaming.service_nombre}
                    {streaming.url && (
                      <>
                        {' · '}
                        <a href={streaming.url} target="_blank" rel="noopener noreferrer" className="anime-details-info-link">
                          Abrir enlace <ExternalLink size={12} />
                        </a>
                      </>
                    )}
                  </p>
                )}
              </div>
            </section>

            <section className="anime-details-section">
              <h4><Tv size={16} /> ¿Dónde lo estás viendo?</h4>
              <div className="anime-details-row">
                <select
                  value={serviceId}
                  onChange={(event) => setServiceId(event.target.value)}
                  className="anime-details-select"
                  aria-label="Servicio de streaming"
                >
                  <option value="">Elegí un servicio</option>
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
                  aria-label="URL del anime en el servicio"
                />
              </div>
              <div className="anime-details-actions">
                <button
                  type="button"
                  className="btn-details-primary"
                  onClick={handleSaveStreaming}
                  disabled={savingStreaming}
                >
                  <Save size={14} /> Guardar
                </button>
                {streaming && (
                  <>
                    <a
                      href={streaming.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-details-secondary"
                    >
                      <ExternalLink size={14} /> Abrir
                    </a>
                    <button
                      type="button"
                      className="btn-details-danger"
                      onClick={handleRemoveStreaming}
                      disabled={savingStreaming}
                    >
                      <Trash2 size={14} /> Quitar
                    </button>
                  </>
                )}
              </div>
            </section>

            <section className="anime-details-section">
              <h4><Star size={16} /> Calificación por temporada</h4>
              <div className="anime-details-row">
                <input
                  type="number"
                  min="1"
                  value={temporada}
                  onChange={(event) => setTemporada(event.target.value)}
                  className="anime-details-number"
                  aria-label="Número de temporada"
                />
                <StarsInput
                  value={seasonRating}
                  onChange={setSeasonRating}
                  disabled={savingRating}
                  label="Calificación de temporada"
                />
                <button
                  type="button"
                  className="btn-details-primary"
                  onClick={handleSaveSeasonRating}
                  disabled={savingRating}
                >
                  Guardar
                </button>
              </div>
            </section>

            <section className="anime-details-section">
              <h4><Star size={16} /> Calificación por episodio</h4>
              <div className="anime-details-row">
                <input
                  type="number"
                  min="1"
                  value={episodio}
                  onChange={(event) => setEpisodio(event.target.value)}
                  className="anime-details-number"
                  placeholder="Ep."
                  aria-label="Número de episodio"
                />
                <StarsInput
                  value={episodeRating}
                  onChange={setEpisodeRating}
                  disabled={savingRating}
                  label="Calificación de episodio"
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
              <h4>Tus calificaciones</h4>
              {ratings.length === 0 ? (
                <p className="anime-details-empty">Todavía no calificaste temporadas ni episodios.</p>
              ) : (
                <ul className="ratings-list">
                  {ratings.map((season) => (
                    <li key={season.temporada} className="ratings-season">
                      <div className="ratings-season-head">
                        <span>Temporada {season.temporada}</span>
                        {season.calificacion ? (
                          <span className="ratings-season-score">
                            {season.calificacion} ★
                            <button
                              type="button"
                              className="rating-delete-btn"
                              onClick={() => handleDeleteRating(season.temporada, 0)}
                              disabled={savingRating}
                              aria-label={`Quitar calificación de temporada ${season.temporada}`}
                            >
                              <X size={12} />
                            </button>
                          </span>
                        ) : (
                          <span className="ratings-season-score muted">Sin nota de temporada</span>
                        )}
                      </div>
                      {season.episodes.length > 0 && (
                        <div className="ratings-episodes">
                          {season.episodes.map((ep) => (
                            <span key={ep.episodio} className="ratings-episode-chip">
                              Ep. {ep.episodio}: {ep.calificacion} ★
                              <button
                                type="button"
                                className="rating-delete-btn"
                                onClick={() => handleDeleteRating(season.temporada, ep.episodio)}
                                disabled={savingRating}
                                aria-label={`Quitar calificación del episodio ${ep.episodio}`}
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
              <h4><Save size={16} /> Tu nota / reseña</h4>
              <div className="anime-details-row">
                <textarea
                  value={nota}
                  onChange={(event) => setNota(event.target.value)}
                  className="anime-details-textarea"
                  placeholder="Escribí una nota o reseña sobre este anime..."
                  aria-label="Nota del anime"
                  maxLength={2000}
                />
                <button
                  type="button"
                  className="btn-details-primary"
                  onClick={handleSaveNota}
                  disabled={savingNota}
                >
                  {savingNota ? 'Guardando…' : 'Guardar nota'}
                </button>
                {nota.trim().length > 0 && (
                  <button
                    type="button"
                    className="btn-details-danger"
                    onClick={() => { setNota(''); handleSaveNota(); }}
                    disabled={savingNota}
                    aria-label="Borrar nota"
                  >
                    <Trash2 size={13} /> Borrar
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
