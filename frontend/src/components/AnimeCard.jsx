import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { ChevronUp, ChevronDown, MoreVertical, Star, Trash2, Check, PlayCircle, Edit2, X, Save, Clock } from 'lucide-react';
import AnimeDetailsModal from './AnimeDetailsModal';
import AnimeCover from './AnimeCover';
import useModal from '../hooks/useModal';
import { useI18n } from '../i18n';

const parseCapitulos = (value) => {
  if (value === '' || value === null || value === undefined) return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : 0;
};

const CAPS_SAVE_DELAY = 400;

const AnimeCard = ({ anime, isWatching, onUpdate, onDelete, isMobile = false }) => {
  const { t } = useI18n();
  const [showMenu, setShowMenu] = useState(false);
  const [showRating, setShowRating] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [rating, setRating] = useState(0);
  const [isEditing, setIsEditing] = useState(false);
  const [capsDraft, setCapsDraft] = useState(null);
  const [editingCaps, setEditingCaps] = useState(false);
  const [capsInput, setCapsInput] = useState('');
  const [menuHeight, setMenuHeight] = useState(200);
  const menuButtonRef = useRef(null);
  const menuRef = useRef(null);
  const menuActionTimerRef = useRef(null);
  const animeRef = useRef(anime);
  const onUpdateRef = useRef(onUpdate);
  const capsDraftRef = useRef(null);
  const capsSaveTimerRef = useRef(null);
  const capsSaveInFlightRef = useRef(false);
  const capsSavePendingRef = useRef(false);
  const capsEditingRef = useRef(false);

  useEffect(() => {
    animeRef.current = anime;
    onUpdateRef.current = onUpdate;
  }, [anime, onUpdate]);

  const flushCapsSave = useCallback(async () => {
    if (capsDraftRef.current === null) return;
    if (capsSaveInFlightRef.current) {
      capsSavePendingRef.current = true;
      return;
    }
    const value = capsDraftRef.current;
    capsSaveInFlightRef.current = true;
    capsSavePendingRef.current = false;
    const current = animeRef.current;
    let success = true;
    try {
      success = await onUpdateRef.current(current.id, {
        capitulos_vistos: value,
        estado: current.estado,
        calificacion: current.calificacion,
        nombre: current.nombre
      });
      if (success === undefined) success = true;
    } catch (err) {
      success = false;
    } finally {
      capsSaveInFlightRef.current = false;
    }

    if (success === false) {
      if (capsDraftRef.current === value) {
        capsDraftRef.current = null;
        setCapsDraft(null);
      }
      if (capsSavePendingRef.current || (capsDraftRef.current !== null && capsDraftRef.current !== value)) {
        capsSavePendingRef.current = false;
        await flushCapsSave();
      }
      return;
    }

    if (capsDraftRef.current !== null && capsDraftRef.current !== value) {
      await flushCapsSave();
      return;
    }
    capsSavePendingRef.current = false;
    capsDraftRef.current = null;
    setCapsDraft(null);
  }, []);

  const scheduleCapsSave = useCallback((immediate = false) => {
    if (capsSaveTimerRef.current) {
      clearTimeout(capsSaveTimerRef.current);
      capsSaveTimerRef.current = null;
    }
    if (immediate) {
      void flushCapsSave();
      return;
    }
    capsSaveTimerRef.current = setTimeout(() => {
      capsSaveTimerRef.current = null;
      void flushCapsSave();
    }, CAPS_SAVE_DELAY);
  }, [flushCapsSave]);

  const setPendingCaps = useCallback((value, immediate = false) => {
    capsDraftRef.current = value;
    setCapsDraft(value);
    scheduleCapsSave(immediate);
  }, [scheduleCapsSave]);

  useEffect(() => () => {
    if (menuActionTimerRef.current) clearTimeout(menuActionTimerRef.current);
    if (capsSaveTimerRef.current) {
      clearTimeout(capsSaveTimerRef.current);
      capsSaveTimerRef.current = null;
    }
    if (capsDraftRef.current !== null) {
      void flushCapsSave();
    }
  }, [flushCapsSave]);

  // Mide la altura real del menú una vez montado para decidir si abre hacia
  // arriba o hacia abajo sin asumir un alto fijo.
  useLayoutEffect(() => {
    if (!showMenu || !menuRef.current) return;
    const measured = menuRef.current.offsetHeight;
    if (measured && Math.abs(measured - menuHeight) > 1) {
      setMenuHeight(measured);
    }
  }, [showMenu, menuHeight]);

  // FIX CRÍTICO: editedData siempre se inicializa con el tipo actual del anime
  const [editedData, setEditedData] = useState({
    nombre: anime.nombre,
    capitulos_vistos: anime.capitulos_vistos,
    calificacion: anime.calificacion ?? null,
    generos: anime.generos || ''
  });

  // FIX: sincronizar si el anime cambia externamente
  useEffect(() => {
    if (!isEditing) {
      setEditedData({
        nombre: anime.nombre,
        capitulos_vistos: anime.capitulos_vistos,
        calificacion: anime.calificacion ?? null,
        generos: anime.generos || ''
      });
    }
  }, [anime.nombre, anime.capitulos_vistos, anime.calificacion, anime.generos, isEditing]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (showMenu &&
          menuButtonRef.current &&
          !menuButtonRef.current.contains(event.target) &&
          menuRef.current &&
          !menuRef.current.contains(event.target)) {
        setShowMenu(false);
      }
    };
    if (showMenu) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [showMenu]);

  const capsValue = capsDraft !== null ? capsDraft : parseCapitulos(anime.capitulos_vistos);

  const handleUpdateCapitulos = (delta) => {
    const next = Math.max(0, capsValue + delta);
    if (next === capsValue) return;
    setPendingCaps(next);
  };

  const startEditCaps = (event) => {
    event.stopPropagation();
    capsEditingRef.current = true;
    setCapsInput(String(capsValue));
    setEditingCaps(true);
  };

  const commitCapsEdit = () => {
    if (!capsEditingRef.current) return;
    capsEditingRef.current = false;
    setEditingCaps(false);
    const raw = capsInput.trim();
    if (raw === '') return;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    const next = Math.floor(parsed);
    if (next !== capsValue) {
      setPendingCaps(next, true);
    }
  };

  const cancelCapsEdit = () => {
    capsEditingRef.current = false;
    setEditingCaps(false);
  };

  const handleChangeEstado = async (nuevoEstado, calificacion = null) => {
    await onUpdate(anime.id, {
      capitulos_vistos: parseCapitulos(anime.capitulos_vistos),
      estado: nuevoEstado,
      calificacion: calificacion !== null ? calificacion : anime.calificacion,
      nombre: anime.nombre
    });
  };

  const resetRatingModal = useCallback(() => {
    setShowRating(false);
    setRating(0);
  }, []);

  const ratingModalRef = useModal(resetRatingModal, { enabled: showRating });

  const handleFinish = async () => {
    await handleChangeEstado('completado', rating);
    resetRatingModal();
  };

  const handleSaveEdit = async () => {
    if (editedData.nombre.trim()) {
      await onUpdate(anime.id, {
        nombre: editedData.nombre.trim(),
        capitulos_vistos: parseCapitulos(editedData.capitulos_vistos),
        estado: anime.estado,
        calificacion: editedData.calificacion ?? anime.calificacion,
        generos: editedData.generos.trim() || null
      });
      setIsEditing(false);
    }
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    setEditedData({
      nombre: anime.nombre,
      capitulos_vistos: anime.capitulos_vistos,
      calificacion: anime.calificacion ?? null,
      generos: anime.generos || ''
    });
  };

  const handleDelete = () => {
    if (window.confirm(t('card.deleteConfirm', { name: anime.nombre }))) {
      onDelete(anime.id);
    }
  };

  const openDetails = () => {
    if (isEditing) return;
    setShowMenu(false);
    setShowDetails(true);
  };

  const handleRowClick = (event) => {
    if (isEditing) return;
    const interactive = event.target.closest?.('button, input, select, textarea, a');
    if (interactive) return;
    openDetails();
  };

  const handleRowKeyDown = (event) => {
    if (event.target !== event.currentTarget) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    openDetails();
  };

  const handleMenuAction = async (action) => {
    setShowMenu(false);
    await new Promise((resolve) => {
      menuActionTimerRef.current = setTimeout(resolve, 50);
    });
    action();
  };

  const getMenuPosition = () => {
    if (!menuButtonRef.current) return { top: 0, left: 0 };
    const rect = menuButtonRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const shouldOpenUpward = spaceBelow < menuHeight;
    return {
      position: 'fixed',
      ...(shouldOpenUpward
        ? { bottom: window.innerHeight - rect.top + 5 + 'px' }
        : { top: rect.bottom + 5 + 'px' }
      ),
      left: isMobile ? '50%' : Math.max(10, rect.left - 140) + 'px',
      transform: isMobile ? 'translateX(-50%)' : 'none'
    };
  };

  // ✨ NUEVO: puede editar si está viendo, completado, abandonado O por ver
  const canEdit = ['viendo', 'completado', 'abandonado', 'por_ver'].includes(anime.estado);

  // Etiqueta compacta: mostramos el primer género disponible en vez del tipo.
  const primaryGenre = (anime.generos || '')
    .split(',')
    .map((genero) => genero.trim())
    .filter(Boolean)[0] || '';

  // ========================================
  // VERSIÓN MÓVIL — fila compacta estilo desktop
  // ========================================
  if (isMobile) {
    const ms = {
      row: {
        display: 'flex', alignItems: 'flex-start', gap: '0.85rem',
        padding: '0.8rem 0.85rem', borderBottom: '1px solid var(--border)',
        background: 'var(--surface)', cursor: isEditing ? 'default' : 'pointer'
      },
      image: {
        width: '48px', height: '68px', objectFit: 'cover',
        border: '1px solid var(--border)', flexShrink: 0, marginTop: '0.1rem'
      },
      center: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.45rem' },
      topLine: { display: 'flex', alignItems: 'flex-start', gap: '0.35rem' },
      name: {
        flex: 1, minWidth: 0, fontWeight: '600', color: 'var(--text-strong)',
        fontSize: '0.9rem', lineHeight: '1.3', overflow: 'hidden',
        display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical'
      },
      metaRow: {
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        gap: '0.5rem', flexWrap: 'wrap'
      },
      metaLeft: { display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' },
      tag: {
        display: 'inline-block', background: 'var(--surface-2)', color: 'var(--primary)',
        fontSize: '0.64rem', padding: '0.15rem 0.45rem', fontWeight: '500'
      },
      subtext: { color: 'var(--text-subtle)', fontSize: '0.72rem' },
      stars: { display: 'flex', gap: '0.08rem', alignItems: 'center' },
      controls: { display: 'flex', alignItems: 'center', gap: '0.35rem', marginLeft: 'auto' },
      capBtn: {
        width: '30px', height: '30px', border: '1px solid var(--border)', background: 'var(--surface-2)',
        cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: 'var(--text)', flexShrink: 0
      },
      capNum: { fontWeight: '700', fontSize: '0.9rem', color: 'var(--text-strong)', minWidth: '28px', textAlign: 'center' },
      capNumBtn: {
        minWidth: '28px', height: '30px', padding: '0 0.2rem', border: 'none', background: 'transparent',
        color: 'var(--text-strong)', fontWeight: '700', fontSize: '0.9rem', cursor: 'text',
        display: 'flex', alignItems: 'center', justifyContent: 'center'
      },
      capInput: {
        width: '48px', height: '30px', padding: 0, border: '1px solid var(--primary)',
        background: 'var(--sunken)', color: 'var(--text-strong)', textAlign: 'center',
        fontWeight: '700', fontSize: '0.9rem', boxSizing: 'border-box'
      },
      menuBtn: {
        width: '32px', height: '32px', padding: 0, border: 'none', background: 'transparent',
        cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: 'var(--text-muted)', flexShrink: 0
      },
      editInput: {
        width: '100%', padding: '0.35rem 0.5rem', border: '1px solid var(--primary)',
        fontSize: '0.85rem', background: 'var(--sunken)',
        color: 'var(--text)', boxSizing: 'border-box'
      },
      editSelect: {
        width: '100%', padding: '0.35rem 0.5rem', border: '1px solid var(--primary)',
        fontSize: '0.85rem', background: 'var(--sunken)',
        color: 'var(--text)', boxSizing: 'border-box'
      },
      editActions: { display: 'flex', gap: '0.5rem', marginTop: '0.1rem' },
      editActionBtn: {
        flex: 1, minHeight: '2rem', border: 'none', cursor: 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem',
        fontSize: '0.68rem', fontWeight: '600', letterSpacing: '0.03em', textTransform: 'uppercase'
      }
    };

    return (
      <>
        <div
          style={ms.row}
          onClick={handleRowClick}
          onKeyDown={handleRowKeyDown}
          role={isEditing ? undefined : 'button'}
          tabIndex={isEditing ? undefined : 0}
        >
          {/* Portada */}
          <AnimeCover
            src={anime.imagen_url}
            alt={anime.nombre}
            style={ms.image}
            fallbackText="?"
          />

          {/* Contenido */}
          <div style={ms.center}>
            <div style={ms.topLine}>
              {isEditing ? (
                <input
                  type="text"
                  value={editedData.nombre}
                  onChange={(e) => setEditedData({ ...editedData, nombre: e.target.value })}
                  style={ms.editInput}
                  autoFocus
                />
              ) : (
                <div style={ms.name}>{anime.nombre}</div>
              )}
            </div>

            {isEditing ? (
              <>
                {anime.estado !== 'por_ver' && (
                  <div style={{ display: 'flex', gap: '0.15rem' }}>
                    {[1,2,3,4,5].map(n => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setEditedData({ ...editedData, calificacion: n })}
                        style={{ padding: '0.1rem', border: 'none', background: 'transparent', cursor: 'pointer' }}
                        aria-label={t('card.rateWith', { count: n })}
                      >
                        <Star size={18} style={{ fill: n <= (editedData.calificacion || 0) ? 'var(--star)' : 'none', color: n <= (editedData.calificacion || 0) ? 'var(--star)' : 'var(--text-subtle)' }} />
                      </button>
                    ))}
                  </div>
                )}
                <input
                  type="number"
                  value={editedData.capitulos_vistos}
                  onChange={(e) => setEditedData({ ...editedData, capitulos_vistos: e.target.value })}
                  style={ms.editInput}
                  min="0"
                  placeholder={t('card.episodesPlaceholder')}
                />
                <input
                  type="text"
                  value={editedData.generos}
                  onChange={(e) => setEditedData({ ...editedData, generos: e.target.value })}
                  style={ms.editInput}
                  maxLength={255}
                  placeholder={t('card.genresPlaceholder')}
                />
                <div style={ms.editActions}>
                  <button
                    onClick={handleCancelEdit}
                    style={{ ...ms.editActionBtn, background: 'var(--surface-2)', color: 'var(--text)', border: '1px solid var(--border)' }}
                  >
                    <X size={14} /> {t('common.cancel')}
                  </button>
                  <button
                    onClick={handleSaveEdit}
                    style={{ ...ms.editActionBtn, background: 'var(--primary)', color: 'var(--on-primary)' }}
                  >
                    <Save size={14} /> {t('common.save')}
                  </button>
                </div>
              </>
            ) : (
              <div style={ms.metaRow}>
                <div style={ms.metaLeft}>
                  {primaryGenre && <span style={ms.tag}>{primaryGenre}</span>}
                  {!isWatching && (
                    <span style={ms.subtext}>{t('card.caps', { count: anime.capitulos_vistos })}</span>
                  )}
                  {['completado', 'abandonado'].includes(anime.estado) && anime.calificacion > 0 && (
                    <div style={ms.stars}>
                      {[1,2,3,4,5].map(n => (
                        <Star key={n} size={12} style={{ fill: n <= anime.calificacion ? 'var(--star)' : 'none', color: n <= anime.calificacion ? 'var(--star)' : 'var(--border-strong)' }} />
                      ))}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginLeft: 'auto' }}>
                  {isWatching && (
                    <div style={ms.controls}>
                      <button onClick={() => handleUpdateCapitulos(-1)} style={ms.capBtn} aria-label={t('card.subtractChapter')}>
                        <ChevronDown size={17} />
                      </button>
                      {editingCaps ? (
                        <input
                          type="number"
                          min="0"
                          step="1"
                          inputMode="numeric"
                          value={capsInput}
                          onChange={(e) => setCapsInput(e.target.value)}
                          onFocus={(e) => e.target.select()}
                          onBlur={commitCapsEdit}
                          onClick={(e) => e.stopPropagation()}
                          onKeyDown={(e) => {
                            e.stopPropagation();
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              commitCapsEdit();
                            } else if (e.key === 'Escape') {
                              e.preventDefault();
                              cancelCapsEdit();
                            }
                          }}
                          style={ms.capInput}
                          aria-label={t('card.editChapters')}
                          autoFocus
                        />
                      ) : (
                        <button type="button" onClick={startEditCaps} style={ms.capNumBtn} aria-label={t('card.editChapters')}>
                          {capsValue}
                        </button>
                      )}
                      <button onClick={() => handleUpdateCapitulos(1)} style={ms.capBtn} aria-label={t('card.addChapter')}>
                        <ChevronUp size={17} />
                      </button>
                    </div>
                  )}
                  {!isEditing && (
                    <button ref={menuButtonRef} onClick={() => setShowMenu(!showMenu)} style={ms.menuBtn} aria-label={t('card.actions')}>
                      <MoreVertical size={19} />
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Menú desplegable — igual que antes */}
        {showMenu && (
          <div ref={menuRef} style={{
            ...getMenuPosition(), background: 'var(--surface)', border: '1px solid var(--border)',
            borderRadius: '0.5rem', boxShadow: 'var(--shadow-md)',
            zIndex: 9999, minWidth: '200px'
          }}>
            {canEdit && (
              <button onClick={() => handleMenuAction(() => setIsEditing(true))}
                style={{ width: '100%', textAlign: 'left', padding: '0.75rem 1rem', border: 'none', background: 'var(--surface)', color: 'var(--text)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', borderTopLeftRadius: '0.5rem', borderTopRightRadius: '0.5rem' }}
                onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'}
                onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
                <Edit2 size={16} /> {t('card.edit')}
              </button>
            )}
            {anime.estado !== 'por_ver' && (
              <button onClick={() => handleMenuAction(() => handleChangeEstado('por_ver'))}
                style={{ width: '100%', textAlign: 'left', padding: '0.75rem 1rem', border: 'none', background: 'var(--surface)', color: 'var(--text)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}
                onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'}
                onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
                <Clock size={16} /> {t('card.moveToPending')}
              </button>
            )}
            {isWatching && (
              <>
                <button onClick={() => handleMenuAction(() => setShowRating(true))}
                  style={{ width: '100%', textAlign: 'left', padding: '0.75rem 1rem', border: 'none', background: 'var(--surface)', color: 'var(--text)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}
                  onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'}
                  onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
                  <Check size={16} /> {t('card.finished')}
                </button>
                <button onClick={() => handleMenuAction(() => handleChangeEstado('abandonado'))}
                  style={{ width: '100%', textAlign: 'left', padding: '0.75rem 1rem', border: 'none', background: 'var(--surface)', color: 'var(--warning)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}
                  onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'}
                  onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
                  <Trash2 size={16} /> {t('card.abandon')}
                </button>
              </>
            )}
            {anime.estado === 'completado' && (
              <button onClick={() => handleMenuAction(() => handleChangeEstado('viendo', 0))}
                style={{ width: '100%', textAlign: 'left', padding: '0.75rem 1rem', border: 'none', background: 'var(--surface)', color: 'var(--text)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}
                onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'}
                onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
                <PlayCircle size={16} /> {t('card.newSeason')}
              </button>
            )}
            {anime.estado === 'abandonado' && (
              <button onClick={() => handleMenuAction(() => handleChangeEstado('viendo'))}
                style={{ width: '100%', textAlign: 'left', padding: '0.75rem 1rem', border: 'none', background: 'var(--surface)', color: 'var(--text)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}
                onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'}
                onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
                <PlayCircle size={16} /> {t('card.resume')}
              </button>
            )}
            {anime.estado === 'por_ver' && (
              <button onClick={() => handleMenuAction(() => handleChangeEstado('viendo'))}
                style={{ width: '100%', textAlign: 'left', padding: '0.75rem 1rem', border: 'none', background: 'var(--surface)', color: 'var(--success)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}
                onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'}
                onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
                <PlayCircle size={16} /> {t('card.startWatching')}
              </button>
            )}
            <button onClick={() => handleMenuAction(handleDelete)}
              style={{ width: '100%', textAlign: 'left', padding: '0.75rem 1rem', border: 'none', background: 'var(--surface)', color: 'var(--danger)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', borderTop: '1px solid var(--border)', borderBottomLeftRadius: '0.5rem', borderBottomRightRadius: '0.5rem' }}
              onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'}
              onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
              <Trash2 size={16} /> {t('common.delete')}
            </button>
          </div>
        )}

        {/* Modal calificación */}
        {showRating && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: '1rem' }}
            onClick={resetRatingModal}>
            <div ref={ratingModalRef} role="dialog" aria-modal="true" aria-label={t('card.ratingAria', { anime: anime.nombre })} style={{ background: 'var(--surface)', borderRadius: '0.5rem', padding: '1.5rem', maxWidth: '24rem', width: '100%' }} onClick={(e) => e.stopPropagation()}>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 'bold', marginBottom: '1rem', color: 'var(--text-strong)', textAlign: 'center' }}>{t('card.ratingTitle', { anime: anime.nombre })}</h3>
              <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem', justifyContent: 'center' }}>
                {[1,2,3,4,5].map(n => (
                  <button key={n} onClick={() => setRating(n)} aria-label={t('details.stars', { count: n })} style={{ padding: '0.5rem', border: 'none', background: 'transparent', cursor: 'pointer' }}>
                    <Star size={36} style={{ fill: n <= rating ? 'var(--star)' : 'none', color: n <= rating ? 'var(--star)' : 'var(--border-strong)' }} />
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button onClick={resetRatingModal} style={{ flex: 1, padding: '0.75rem', background: 'var(--surface-2)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: '0.5rem', fontWeight: '500', cursor: 'pointer' }}>{t('common.cancel')}</button>
                <button onClick={handleFinish} style={{ flex: 1, padding: '0.75rem', background: 'var(--primary)', color: 'var(--on-primary)', border: 'none', borderRadius: '0.5rem', fontWeight: '500', cursor: 'pointer' }}>{rating === 0 ? t('card.finishUnrated') : t('card.finish')}</button>
              </div>
            </div>
          </div>
        )}

        {showDetails && (
          <AnimeDetailsModal anime={anime} onClose={() => setShowDetails(false)} />
        )}
      </>
    );
  }

  // ========================================
  // VERSIÓN DESKTOP
  // ========================================
  const isNotWatching = !isWatching;
  const styles = {
    row: {
      display: 'grid',
      gridTemplateColumns: isWatching
        ? '80px 1fr 150px 150px 100px'
        : '80px 1fr 150px 150px 140px 100px',
      gap: '1rem', padding: '1rem', borderBottom: '1px solid var(--border)',
      alignItems: 'center', background: 'var(--surface)', transition: 'background-color 0.2s',
      cursor: isEditing ? 'default' : 'pointer'
    },
    image: { width: '70px', height: '100px', objectFit: 'cover', borderRadius: '0.375rem', border: '2px solid var(--border)' },
    input: { width: '100%', padding: '0.5rem', border: '1px solid var(--primary)', borderRadius: '0.375rem', fontSize: '0.875rem', boxSizing: 'border-box', background: 'var(--sunken)', color: 'var(--text)' },
    select: { width: '100%', padding: '0.375rem', border: '1px solid var(--primary)', borderRadius: '0.375rem', fontSize: '0.75rem', background: 'var(--sunken)', color: 'var(--text)', boxSizing: 'border-box' },
    capsInput: { width: '80px', padding: '0.375rem', border: '1px solid var(--primary)', borderRadius: '0.375rem', fontSize: '0.875rem', background: 'var(--sunken)', color: 'var(--text)', textAlign: 'center' },
    name: { fontWeight: '500', color: 'var(--text-strong)', fontSize: '0.9rem' },
    tag: { display: 'inline-block', background: 'var(--surface-2)', color: 'var(--primary)', fontSize: '0.75rem', padding: '0.25rem 0.5rem', borderRadius: '0.25rem', fontWeight: '500' },
    capitulosControls: { display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'var(--sunken)', borderRadius: '0.5rem', padding: '0.25rem 0.5rem', width: 'fit-content' },
    capitulosButton: { padding: '0.25rem', border: 'none', background: 'transparent', cursor: 'pointer', borderRadius: '0.25rem', display: 'flex', alignItems: 'center', transition: 'background-color 0.2s', color: 'var(--text)' },
    capitulosNumber: { fontWeight: '600', fontSize: '1rem', minWidth: '40px', textAlign: 'center', color: 'var(--text-strong)' },
    capitulosNumberBtn: {
      fontWeight: '600', fontSize: '1rem', minWidth: '40px', padding: '0.15rem 0.25rem', border: 'none',
      background: 'transparent', cursor: 'text', textAlign: 'center', color: 'var(--text-strong)'
    },
    capitulosInput: {
      width: '56px', padding: '0.25rem', border: '1px solid var(--primary)', borderRadius: '0.25rem',
      fontSize: '1rem', fontWeight: '600', background: 'var(--sunken)', color: 'var(--text-strong)',
      textAlign: 'center', boxSizing: 'border-box'
    },
    link: { color: 'var(--primary)', fontSize: '0.875rem', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '0.25rem' },
    starContainer: { display: 'flex', gap: '0.25rem' },
    menuButton: { padding: '0.375rem', border: 'none', background: 'transparent', cursor: 'pointer', borderRadius: '0.25rem', transition: 'background-color 0.2s' },
    iconButton: { padding: '0.5rem', border: 'none', borderRadius: '0.375rem', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s' }
  };

  const menuItemStyle = (color = 'var(--text)', isFirst = false, isLast = false) => ({
    width: '100%', textAlign: 'left', padding: '0.75rem 1rem', border: 'none',
    background: 'var(--surface)', color, cursor: 'pointer', display: 'flex',
    alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem',
    ...(isFirst ? { borderTopLeftRadius: '0.5rem', borderTopRightRadius: '0.5rem' } : {}),
    ...(isLast ? { borderBottomLeftRadius: '0.5rem', borderBottomRightRadius: '0.5rem', borderTop: '1px solid var(--border)' } : {})
  });

  return (
    <>
      <div
        style={styles.row}
        onClick={handleRowClick}
        onKeyDown={handleRowKeyDown}
        role={isEditing ? undefined : 'button'}
        tabIndex={isEditing ? undefined : 0}
      >
        <div><AnimeCover src={anime.imagen_url} alt={anime.nombre} style={styles.image} /></div>

        <div>
          {isEditing ? (
            <>
              <input type="text" value={editedData.nombre} onChange={(e) => setEditedData({ ...editedData, nombre: e.target.value })} style={styles.input} autoFocus />
              <input
                type="text"
                value={editedData.generos}
                onChange={(e) => setEditedData({ ...editedData, generos: e.target.value })}
                style={{ ...styles.input, marginTop: '0.35rem' }}
                maxLength={255}
                placeholder={t('card.genresPlaceholder')}
              />
            </>
          ) : (
            <div style={styles.name}>{anime.nombre}</div>
          )}
        </div>

        <div>
          {!isEditing && primaryGenre && <span style={styles.tag}>{primaryGenre}</span>}
        </div>

        <div>
          {isEditing ? (
            // ✨ Al editar completado/abandonado, mostrar input de caps también
            <input type="number" value={editedData.capitulos_vistos} onChange={(e) => setEditedData({ ...editedData, capitulos_vistos: e.target.value })} style={styles.capsInput} min="0" />
          ) : isWatching ? (
            <div style={styles.capitulosControls}>
              <button onClick={() => handleUpdateCapitulos(-1)} aria-label={t('card.removeChapter')} style={styles.capitulosButton} onMouseOver={(e) => e.target.style.background = 'var(--border)'} onMouseOut={(e) => e.target.style.background = 'transparent'}>
                <ChevronDown size={18} />
              </button>
              {editingCaps ? (
                <input
                  type="number"
                  min="0"
                  step="1"
                  inputMode="numeric"
                  value={capsInput}
                  onChange={(e) => setCapsInput(e.target.value)}
                  onFocus={(e) => e.target.select()}
                  onBlur={commitCapsEdit}
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitCapsEdit();
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      cancelCapsEdit();
                    }
                  }}
                  style={styles.capitulosInput}
                  aria-label={t('card.editChapters')}
                  autoFocus
                />
              ) : (
                <button type="button" onClick={startEditCaps} style={styles.capitulosNumberBtn} aria-label={t('card.editChapters')}>
                  {capsValue}
                </button>
              )}
              <button onClick={() => handleUpdateCapitulos(1)} aria-label={t('card.markChapter')} style={styles.capitulosButton} onMouseOver={(e) => e.target.style.background = 'var(--border)'} onMouseOut={(e) => e.target.style.background = 'transparent'}>
                <ChevronUp size={18} />
              </button>
            </div>
          ) : (
            <span style={{ color: 'var(--text-subtle)', fontSize: '0.875rem' }}>{t('card.caps', { count: anime.capitulos_vistos })}</span>
          )}
        </div>


        {isNotWatching && (
          <div style={styles.starContainer}>
            {isEditing && anime.estado !== 'por_ver' ? (
              <div style={{ display: 'flex', gap: '0.2rem' }}>
                {[1,2,3,4,5].map(n => (
                  <button key={n} onClick={() => setEditedData({ ...editedData, calificacion: n })} aria-label={t('details.stars', { count: n })} style={{ padding: '0.1rem', border: 'none', background: 'transparent', cursor: 'pointer' }}>
                    <Star size={18} style={{ fill: n <= (editedData.calificacion || 0) ? 'var(--star)' : 'none', color: n <= (editedData.calificacion || 0) ? 'var(--star)' : 'var(--text-subtle)' }} />
                  </button>
                ))}
              </div>
            ) : ['completado', 'abandonado'].includes(anime.estado) && anime.calificacion > 0 ? (
              [1,2,3,4,5].map(n => (
                <Star key={n} size={16} style={{ fill: n <= anime.calificacion ? 'var(--star)' : 'none', color: n <= anime.calificacion ? 'var(--star)' : 'var(--border-strong)' }} />
              ))
            ) : (
              <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                {anime.estado === 'abandonado' ? t('card.abandoned') : anime.estado === 'por_ver' ? t('card.pending') : t('card.unrated')}
              </span>
            )}
          </div>
        )}

        <div>
          {isEditing ? (
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button onClick={handleSaveEdit} aria-label={t('card.saveChanges')} style={{ ...styles.iconButton, background: 'var(--success)', color: 'var(--on-primary)' }}><Save size={16} /></button>
              <button onClick={handleCancelEdit} aria-label={t('card.cancelEdit')} style={{ ...styles.iconButton, background: 'var(--danger)', color: 'var(--on-primary)' }}><X size={16} /></button>
            </div>
          ) : (
            <button ref={menuButtonRef} onClick={(e) => { e.stopPropagation(); setShowMenu(!showMenu); }} aria-label={t('card.actions')} style={styles.menuButton} onMouseOver={(e) => e.target.style.background = 'var(--border)'} onMouseOut={(e) => e.target.style.background = 'transparent'}>
              <MoreVertical size={20} style={{ color: 'var(--text-subtle)' }} />
            </button>
          )}
        </div>
      </div>

      {/* Menú desktop */}
      {showMenu && (
        <div ref={menuRef} style={{ ...getMenuPosition(), background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '0.5rem', boxShadow: 'var(--shadow-md)', zIndex: 9999, minWidth: '10rem' }}>
          {/* ✨ Editar disponible en completado y abandonado también */}
          {canEdit && (
            <button onClick={() => handleMenuAction(() => setIsEditing(true))} style={menuItemStyle('var(--text)', true)}
              onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'} onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
              <Edit2 size={16} /> {t('card.edit')}
            </button>
          )}
          {anime.estado !== 'por_ver' && (
            <button onClick={() => handleMenuAction(() => handleChangeEstado('por_ver'))} style={menuItemStyle()}
              onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'} onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
              <Clock size={16} /> {t('card.moveToPending')}
            </button>
          )}
          {isWatching && (
            <>
              <button onClick={() => handleMenuAction(() => setShowRating(true))} style={menuItemStyle()}
                onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'} onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
                <Check size={16} /> {t('card.finished')}
              </button>
              <button onClick={() => handleMenuAction(() => handleChangeEstado('abandonado'))} style={menuItemStyle('var(--warning)')}
                onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'} onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
                <Trash2 size={16} /> {t('card.abandon')}
              </button>
            </>
          )}
          {anime.estado === 'completado' && (
            <button onClick={() => handleMenuAction(() => handleChangeEstado('viendo', 0))} style={menuItemStyle()}
              onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'} onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
              <PlayCircle size={16} /> {t('card.newSeason')}
            </button>
          )}
          {anime.estado === 'abandonado' && (
            <button onClick={() => handleMenuAction(() => handleChangeEstado('viendo'))} style={menuItemStyle()}
              onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'} onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
              <PlayCircle size={16} /> {t('card.resume')}
            </button>
          )}
          {anime.estado === 'por_ver' && (
            <button onClick={() => handleMenuAction(() => handleChangeEstado('viendo'))} style={menuItemStyle('var(--success)', true)}
              onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'} onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
              <PlayCircle size={16} /> {t('card.startWatching')}
            </button>
          )}
          <button onClick={() => handleMenuAction(handleDelete)} style={menuItemStyle('var(--danger)', false, true)}
            onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'} onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
            <Trash2 size={16} /> {t('common.delete')}
          </button>
        </div>
      )}

      {/* Modal calificación */}
      {showRating && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }} onClick={resetRatingModal}>
          <div ref={ratingModalRef} role="dialog" aria-modal="true" aria-label={t('card.ratingAria', { anime: anime.nombre })} style={{ background: 'var(--surface)', borderRadius: '0.5rem', padding: '1.5rem', maxWidth: '24rem', width: '100%' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 'bold', marginBottom: '1rem', color: 'var(--text-strong)', textAlign: 'center' }}>{t('card.ratingTitle', { anime: anime.nombre })}</h3>
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem', justifyContent: 'center' }}>
              {[1,2,3,4,5].map(n => (
                <button key={n} onClick={() => setRating(n)} aria-label={t('details.stars', { count: n })} style={{ padding: '0.5rem', border: 'none', background: 'transparent', cursor: 'pointer' }}>
                  <Star size={32} style={{ fill: n <= rating ? 'var(--star)' : 'none', color: n <= rating ? 'var(--star)' : 'var(--border-strong)' }} />
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button onClick={resetRatingModal} style={{ flex: 1, padding: '0.75rem', background: 'var(--surface-2)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: '0.5rem', fontWeight: '500', cursor: 'pointer' }}>{t('common.cancel')}</button>
              <button onClick={handleFinish} style={{ flex: 1, padding: '0.75rem', background: 'var(--primary)', color: 'var(--on-primary)', border: 'none', borderRadius: '0.5rem', fontWeight: '500', cursor: 'pointer' }}>{rating === 0 ? t('card.finishUnrated') : t('card.finish')}</button>
            </div>
          </div>
        </div>
      )}

      {showDetails && (
        <AnimeDetailsModal anime={anime} onClose={() => setShowDetails(false)} />
      )}
    </>
  );
};

export default AnimeCard;