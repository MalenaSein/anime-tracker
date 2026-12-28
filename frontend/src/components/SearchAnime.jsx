import React, { useState } from 'react';
import { Search, Star, Plus, Check, Loader2 } from 'lucide-react';
import { animeAPI } from '../services/api';
import AnimeCover from './AnimeCover';
import NewsFeed from './NewsFeed';

const SearchAnime = ({ onAdd }) => {
  const [term, setTerm] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [searched, setSearched] = useState(false);
  const [addingId, setAddingId] = useState(null);

  const handleSearch = async (event) => {
    event.preventDefault();
    const q = term.trim();
    if (!q) return;

    setLoading(true);
    setError('');
    try {
      const data = await animeAPI.search(q);
      setResults(Array.isArray(data.results) ? data.results : []);
      setSearched(true);
    } catch (err) {
      setError(err.message || 'No se pudo buscar. Intentá nuevamente.');
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  const handleAdd = async (item) => {
    setAddingId(item.external_id);
    try {
      const ok = await onAdd(item);
      if (ok) {
        setResults((previous) => previous.map((result) => (
          result.external_id === item.external_id ? { ...result, en_lista: true } : result
        )));
      }
    } finally {
      setAddingId(null);
    }
  };

  return (
    <section className="search-anime">
      <form className="social-inline-form" onSubmit={handleSearch} role="search">
        <input
          type="search"
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          className="anime-details-input"
          placeholder="Buscá un anime por nombre..."
          aria-label="Buscar anime"
          maxLength={100}
          autoComplete="off"
        />
        <button
          type="submit"
          className="btn-details-primary wa-search-btn"
          disabled={loading || !term.trim()}
          aria-label="Buscar"
          title="Buscar"
        >
          {loading ? <Loader2 size={14} className="spin" /> : <Search size={14} />}
        </button>
      </form>

      {error && (
        <div role="alert" className="dashboard-alert form-error">
          <span>{error}</span>
        </div>
      )}

      {searched && !loading && !error && results.length === 0 && (
        <div className="list-empty">No se encontraron animes para “{term.trim()}”.</div>
      )}

      {results.length > 0 && (
        <div className="search-anime-grid">
          {results.map((item) => (
            <article key={item.external_id} className="search-anime-card">
              <div className="search-anime-cover">
                {item.imagen_url ? (
                  <AnimeCover src={item.imagen_url} alt="" fallbackText="Sin portada" />
                ) : (
                  <span className="search-anime-cover-fallback">Sin portada</span>
                )}
              </div>
              <div className="search-anime-info">
                <h3 className="search-anime-title">{item.titulo}</h3>
                {item.titulo_alternativo && (
                  <div className="search-anime-alt">{item.titulo_alternativo}</div>
                )}
                <div className="search-anime-meta">
                  {item.puntuacion != null && (
                    <span className="search-anime-score">
                      <Star size={13} fill="currentColor" /> {Number(item.puntuacion).toFixed(1)}
                    </span>
                  )}
                  {item.formato && <span>{item.formato}</span>}
                  {item.episodios != null && <span>{item.episodios} eps</span>}
                  {item.anio != null && <span>{item.anio}</span>}
                </div>
                {item.generos && <div className="search-anime-genres">{item.generos}</div>}
                {item.descripcion && <p className="search-anime-desc">{item.descripcion}</p>}
                <button
                  type="button"
                  className="btn btn-outline search-anime-add"
                  disabled={item.en_lista || addingId === item.external_id}
                  onClick={() => handleAdd(item)}
                >
                  {item.en_lista
                    ? <><Check size={15} /> En tu lista</>
                    : addingId === item.external_id
                      ? <><Loader2 size={15} /> Agregando...</>
                      : <><Plus size={15} /> Agregar</>}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <NewsFeed />
    </section>
  );
};

export default SearchAnime;
