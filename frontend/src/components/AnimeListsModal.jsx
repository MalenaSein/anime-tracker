import React, { useEffect, useState } from 'react';
import { X, Plus, Trash2, Loader2, ListChecks, Pencil } from 'lucide-react';
import { listAPI } from '../services/api';

const MAX_LISTS = 50;

const AnimeListsModal = ({ show, onClose, animes = [] }) => {
  const [lists, setLists] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [newName, setNewName] = useState('');
  const [renameValue, setRenameValue] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [animeToAdd, setAnimeToAdd] = useState('');

  useEffect(() => {
    if (!show) return undefined;
    let cancelled = false;
    setLoading(true);
    setError('');

    listAPI.getAll()
      .then((data) => {
        if (!cancelled) setLists(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'No se pudieron cargar las listas');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [show]);

  useEffect(() => {
    if (!show) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [show, onClose]);

  if (!show) return null;

  const syncCounts = (updated) => {
    setLists((previous) => previous.map((list) => (
      list.id === updated.id ? { ...list, item_count: updated.animes.length } : list
    )));
  };

  const handleSelect = async (id) => {
    setError('');
    setBusy(true);
    setRenaming(false);
    try {
      const data = await listAPI.get(id);
      setSelected(data);
      setRenameValue(data.nombre);
    } catch (err) {
      setError(err.message || 'No se pudo abrir la lista');
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async (event) => {
    event.preventDefault();
    const nombre = newName.trim();
    if (!nombre) return;
    setError('');
    setBusy(true);
    try {
      const created = await listAPI.create(nombre);
      setLists((previous) => [...previous, { ...created, animes: undefined }]);
      setNewName('');
      setSelected(created);
      setRenameValue(created.nombre);
    } catch (err) {
      setError(err.message || 'No se pudo crear la lista');
    } finally {
      setBusy(false);
    }
  };

  const handleRename = async () => {
    if (!selected) return;
    const nombre = renameValue.trim();
    if (!nombre || nombre === selected.nombre) {
      setRenaming(false);
      return;
    }
    setError('');
    setBusy(true);
    try {
      const updated = await listAPI.update(selected.id, nombre);
      setSelected(updated);
      setLists((previous) => previous.map((list) => (
        list.id === updated.id ? { ...list, nombre: updated.nombre } : list
      )));
      setRenaming(false);
    } catch (err) {
      setError(err.message || 'No se pudo renombrar la lista');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteList = async () => {
    if (!selected) return;
    setError('');
    setBusy(true);
    try {
      await listAPI.remove(selected.id);
      setLists((previous) => previous.filter((list) => list.id !== selected.id));
      setSelected(null);
    } catch (err) {
      setError(err.message || 'No se pudo eliminar la lista');
    } finally {
      setBusy(false);
    }
  };

  const handleAddItem = async (event) => {
    event.preventDefault();
    if (!selected || !animeToAdd) return;
    setError('');
    setBusy(true);
    try {
      const updated = await listAPI.addItem(selected.id, Number(animeToAdd));
      setSelected(updated);
      syncCounts(updated);
      setAnimeToAdd('');
    } catch (err) {
      setError(err.message || 'No se pudo agregar el anime');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveItem = async (animeId) => {
    if (!selected) return;
    setError('');
    setBusy(true);
    try {
      const updated = await listAPI.removeItem(selected.id, animeId);
      setSelected(updated);
      syncCounts(updated);
    } catch (err) {
      setError(err.message || 'No se pudo quitar el anime');
    } finally {
      setBusy(false);
    }
  };

  const selectedIds = new Set((selected?.animes || []).map((anime) => anime.id));
  const availableAnimes = animes.filter((anime) => !selectedIds.has(anime.id));

  return (
    <div className="social-overlay" onClick={onClose}>
      <div
        className="anime-lists-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Listas personalizadas"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="social-head">
          <span className="social-head-title">
            <ListChecks size={18} /> Mis listas
          </span>
          <button type="button" className="anime-details-close" onClick={onClose} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>

        {error && <div className="anime-details-error">{error}</div>}

        <form className="anime-lists-create" onSubmit={handleCreate}>
          <input
            type="text"
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            className="anime-details-input"
            placeholder="Nueva lista (p. ej. Favoritos)"
            aria-label="Nombre de la nueva lista"
            maxLength={60}
          />
          <button type="submit" className="btn-details-primary" disabled={busy || !newName.trim()}>
            <Plus size={15} /> Crear
          </button>
        </form>

        {loading ? (
          <div className="anime-details-loading">
            <Loader2 size={18} className="spin" /> Cargando...
          </div>
        ) : lists.length === 0 ? (
          <p className="anime-details-empty">
            Todavía no tenés listas. Creá una para agrupar tus animes (máx. {MAX_LISTS}).
          </p>
        ) : (
          <div className="anime-lists-body">
            <ul className="anime-lists-nav">
              {lists.map((list) => (
                <li key={list.id}>
                  <button
                    type="button"
                    className={`anime-lists-nav-item ${selected?.id === list.id ? 'is-active' : ''}`}
                    onClick={() => handleSelect(list.id)}
                    disabled={busy}
                  >
                    <span className="anime-lists-nav-name">{list.nombre}</span>
                    <span className="anime-lists-nav-count">{list.item_count ?? 0}</span>
                  </button>
                </li>
              ))}
            </ul>

            <div className="anime-lists-detail">
              {!selected ? (
                <p className="anime-details-empty">Elegí una lista para ver su contenido.</p>
              ) : (
                <>
                  <div className="anime-lists-detail-head">
                    {renaming ? (
                      <form
                        className="anime-lists-rename"
                        onSubmit={(event) => { event.preventDefault(); handleRename(); }}
                      >
                        <input
                          type="text"
                          value={renameValue}
                          onChange={(event) => setRenameValue(event.target.value)}
                          className="anime-details-input"
                          aria-label="Nuevo nombre de la lista"
                          maxLength={60}
                          autoFocus
                        />
                        <button type="submit" className="btn-details-primary" disabled={busy}>Guardar</button>
                        <button type="button" className="btn-details-secondary" onClick={() => setRenaming(false)}>Cancelar</button>
                      </form>
                    ) : (
                      <>
                        <h4 className="anime-lists-detail-title">{selected.nombre}</h4>
                        <button
                          type="button"
                          className="btn-details-secondary"
                          onClick={() => { setRenameValue(selected.nombre); setRenaming(true); }}
                          aria-label="Renombrar lista"
                        >
                          <Pencil size={13} /> Renombrar
                        </button>
                        <button
                          type="button"
                          className="btn-details-danger"
                          onClick={handleDeleteList}
                          disabled={busy}
                          aria-label="Eliminar lista"
                        >
                          <Trash2 size={13} /> Eliminar
                        </button>
                      </>
                    )}
                  </div>

                  <form className="anime-lists-add" onSubmit={handleAddItem}>
                    <select
                      value={animeToAdd}
                      onChange={(event) => setAnimeToAdd(event.target.value)}
                      className="anime-details-select"
                      aria-label="Anime para agregar"
                      disabled={availableAnimes.length === 0}
                    >
                      <option value="">
                        {availableAnimes.length === 0 ? 'Todos tus animes están en la lista' : 'Agregar un anime...'}
                      </option>
                      {availableAnimes.map((anime) => (
                        <option key={anime.id} value={anime.id}>{anime.nombre}</option>
                      ))}
                    </select>
                    <button type="submit" className="btn-details-primary" disabled={busy || !animeToAdd}>
                      <Plus size={14} /> Agregar
                    </button>
                  </form>

                  {selected.animes.length === 0 ? (
                    <p className="anime-details-empty">Esta lista está vacía.</p>
                  ) : (
                    <ul className="anime-lists-items">
                      {selected.animes.map((anime) => (
                        <li key={anime.id} className="anime-lists-item">
                          <img
                            src={anime.imagen_url || 'https://placehold.co/40x56/374151/9ca3af?text=%20'}
                            alt=""
                            className="anime-lists-item-cover"
                            onError={(event) => {
                              event.currentTarget.onerror = null;
                              event.currentTarget.src = 'https://placehold.co/40x56/374151/9ca3af?text=%20';
                            }}
                          />
                          <span className="anime-lists-item-name">{anime.nombre}</span>
                          <span className="anime-lists-item-meta">{anime.estado}</span>
                          <button
                            type="button"
                            className="btn-details-danger"
                            onClick={() => handleRemoveItem(anime.id)}
                            disabled={busy}
                            aria-label={`Quitar ${anime.nombre} de la lista`}
                          >
                            <Trash2 size={13} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AnimeListsModal;
