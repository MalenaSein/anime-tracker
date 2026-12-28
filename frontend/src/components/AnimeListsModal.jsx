import React, { useEffect, useState } from 'react';
import { X, Plus, Trash2, Loader2, ListChecks, Pencil } from 'lucide-react';
import { listAPI } from '../services/api';
import AnimeCover from './AnimeCover';
import AnimeDetailsModal from './AnimeDetailsModal';
import useModal from '../hooks/useModal';
import { useI18n } from '../i18n';

const MAX_LISTS = 50;

const AnimeListsModal = ({ show, onClose, animes = [] }) => {
  const { t } = useI18n();
  const [lists, setLists] = useState([]);
  const [selected, setSelected] = useState(null);
  const [detailAnime, setDetailAnime] = useState(null);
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
        if (!cancelled) setError(err.message || t('lists.loadError'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [show, t]);

  useEffect(() => {
    if (!show) setDetailAnime(null);
  }, [show]);

  const containerRef = useModal(onClose, { enabled: show });

  if (!show) return null;

  const openAnimeDetails = (anime, event) => {
    if (event?.target?.closest?.('button, input, select, textarea, a')) return;
    setDetailAnime(anime);
  };

  const handleAnimeKeyDown = (anime, event) => {
    if (event.target !== event.currentTarget) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    setDetailAnime(anime);
  };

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
      setError(err.message || t('lists.openError'));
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
      const normalized = { ...created, animes: Array.isArray(created?.animes) ? created.animes : [] };
      setLists((previous) => [...previous, { ...normalized, animes: undefined }]);
      setNewName('');
      setSelected(normalized);
      setRenameValue(normalized.nombre);
    } catch (err) {
      setError(err.message || t('lists.createError'));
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
      setError(err.message || t('lists.renameError'));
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
      setError(err.message || t('lists.deleteError'));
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
      setError(err.message || t('lists.addError'));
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
      setError(err.message || t('lists.removeError'));
    } finally {
      setBusy(false);
    }
  };

  const selectedIds = new Set((selected?.animes || []).map((anime) => anime.id));
  const availableAnimes = animes.filter((anime) => !selectedIds.has(anime.id));

  return (
    <>
    <div className="social-overlay" onClick={onClose}>
      <div
        className="anime-lists-modal"
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-label={t('lists.aria')}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="social-head">
          <span className="social-head-title">
            <ListChecks size={18} /> {t('lists.title')}
          </span>
          <button type="button" className="anime-details-close" onClick={onClose} aria-label={t('common.close')}>
            <X size={18} />
          </button>
        </div>

        {error && <div className="anime-details-error" role="alert">{error}</div>}

        <form className="anime-lists-create" onSubmit={handleCreate}>
          <input
            type="text"
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            className="anime-details-input"
            placeholder={t('lists.newPlaceholder')}
            aria-label={t('lists.newAria')}
            maxLength={60}
          />
          <button type="submit" className="btn-details-primary" disabled={busy || !newName.trim()}>
            <Plus size={15} /> {t('lists.create')}
          </button>
        </form>

        {loading ? (
          <div className="anime-details-loading">
            <Loader2 size={18} className="spin" /> {t('common.loading')}
          </div>
        ) : lists.length === 0 ? (
          <p className="anime-details-empty">
            {t('lists.empty', { max: MAX_LISTS })}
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
                <p className="anime-details-empty">{t('lists.choose')}</p>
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
                          aria-label={t('lists.renameAria')}
                          maxLength={60}
                          autoFocus
                        />
                        <button type="submit" className="btn-details-primary" disabled={busy}>{t('common.save')}</button>
                        <button type="button" className="btn-details-secondary" onClick={() => setRenaming(false)}>{t('common.cancel')}</button>
                      </form>
                    ) : (
                      <>
                        <h4 className="anime-lists-detail-title">{selected.nombre}</h4>
                        <button
                          type="button"
                          className="btn-details-secondary"
                          onClick={() => { setRenameValue(selected.nombre); setRenaming(true); }}
                          aria-label={t('lists.rename')}
                        >
                          <Pencil size={13} /> {t('lists.rename')}
                        </button>
                        <button
                          type="button"
                          className="btn-details-danger"
                          onClick={handleDeleteList}
                          disabled={busy}
                          aria-label={t('lists.delete')}
                        >
                          <Trash2 size={13} /> {t('lists.delete')}
                        </button>
                      </>
                    )}
                  </div>

                  <form className="anime-lists-add" onSubmit={handleAddItem}>
                    <select
                      value={animeToAdd}
                      onChange={(event) => setAnimeToAdd(event.target.value)}
                      className="anime-details-select"
                      aria-label={t('lists.addAria')}
                      disabled={availableAnimes.length === 0}
                    >
                      <option value="">
                        {availableAnimes.length === 0 ? t('lists.allInList') : t('lists.addPlaceholder')}
                      </option>
                      {availableAnimes.map((anime) => (
                        <option key={anime.id} value={anime.id}>{anime.nombre}</option>
                      ))}
                    </select>
                    <button type="submit" className="btn-details-primary" disabled={busy || !animeToAdd}>
                      <Plus size={14} /> {t('lists.add')}
                    </button>
                  </form>

                  {(selected.animes || []).length === 0 ? (
                    <p className="anime-details-empty">{t('lists.emptyList')}</p>
                  ) : (
                    <ul className="anime-lists-items">
                      {(selected.animes || []).map((anime) => (
                        <li
                          key={anime.id}
                          className="anime-lists-item"
                          style={{ cursor: 'pointer' }}
                          onClick={(event) => openAnimeDetails(anime, event)}
                          onKeyDown={(event) => handleAnimeKeyDown(anime, event)}
                          role="button"
                          tabIndex={0}
                        >
                          <AnimeCover
                            src={anime.imagen_url}
                            alt=""
                            className="anime-lists-item-cover"
                            fallbackText=""
                          />
                          <span className="anime-lists-item-name">{anime.nombre}</span>
                          <span className="anime-lists-item-meta">{anime.estado}</span>
                          <button
                            type="button"
                            className="btn-details-danger"
                            onClick={(event) => {
                              event.stopPropagation();
                              handleRemoveItem(anime.id);
                            }}
                            disabled={busy}
                            aria-label={t('lists.removeAria', { anime: anime.nombre })}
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
    {detailAnime && (
      <AnimeDetailsModal anime={detailAnime} onClose={() => setDetailAnime(null)} />
    )}
    </>
  );
};

export default AnimeListsModal;
