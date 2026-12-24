import React, { useState, useEffect, useRef } from 'react';
import { ChevronUp, ChevronDown, MoreVertical, Star, Trash2, Check, PlayCircle, Edit2, X, Save, PauseCircle, Tv, Clock } from 'lucide-react';
import { ANIME_TYPES } from '../constants/animeTypes';
import AnimeDetailsModal from './AnimeDetailsModal';

const AnimeCard = ({ anime, isWatching, onUpdate, onDelete, isMobile = false }) => {
  const [showMenu, setShowMenu] = useState(false);
  const [showRating, setShowRating] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [rating, setRating] = useState(0);
  const [isEditing, setIsEditing] = useState(false);
  const [updatingCaps, setUpdatingCaps] = useState(false);
  const menuButtonRef = useRef(null);
  const menuRef = useRef(null);

  // FIX CRÍTICO: editedData siempre se inicializa con el tipo actual del anime
  const [editedData, setEditedData] = useState({
    nombre: anime.nombre,
    tipo: anime.tipo,
    capitulos_vistos: anime.capitulos_vistos,
    calificacion: anime.calificacion ?? null
  });

  // FIX: sincronizar si el anime cambia externamente
  useEffect(() => {
    if (!isEditing) {
      setEditedData({
        nombre: anime.nombre,
        tipo: anime.tipo,
        capitulos_vistos: anime.capitulos_vistos,
        calificacion: anime.calificacion ?? null
      });
    }
  }, [anime.nombre, anime.tipo, anime.capitulos_vistos, anime.calificacion, isEditing]);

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

  const handleUpdateCapitulos = async (delta) => {
    if (updatingCaps) return;
    setUpdatingCaps(true);
    try {
      const newCaps = Math.max(0, anime.capitulos_vistos + delta);
      await onUpdate(anime.id, {
        capitulos_vistos: newCaps,
        estado: anime.estado,
        calificacion: anime.calificacion,
        nombre: anime.nombre,
        tipo: anime.tipo  // FIX: siempre incluir tipo
      });
    } finally {
      setUpdatingCaps(false);
    }
  };

  const handleChangeEstado = async (nuevoEstado, calificacion = null) => {
    await onUpdate(anime.id, {
      capitulos_vistos: anime.capitulos_vistos,
      estado: nuevoEstado,
      calificacion: calificacion !== null ? calificacion : anime.calificacion,
      nombre: anime.nombre,
      tipo: anime.tipo  // FIX: siempre incluir tipo
    });
  };

  const resetRatingModal = () => {
    setShowRating(false);
    setRating(0);
  };

  const handleFinish = async () => {
    await handleChangeEstado('completado', rating);
    resetRatingModal();
  };

  // FIX CRÍTICO: handleSaveEdit envía tipo correctamente
  const handleSaveEdit = async () => {
    if (editedData.nombre.trim()) {
      await onUpdate(anime.id, {
        nombre: editedData.nombre.trim(),
        tipo: editedData.tipo,   // ← aquí está el fix del tipo
        capitulos_vistos: editedData.capitulos_vistos,
        estado: anime.estado,
        calificacion: editedData.calificacion ?? anime.calificacion
      });
      setIsEditing(false);
    }
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    setEditedData({
      nombre: anime.nombre,
      tipo: anime.tipo,
      capitulos_vistos: anime.capitulos_vistos,
      calificacion: anime.calificacion ?? null
    });
  };

  const handleDelete = () => {
    if (window.confirm(`¿Eliminar "${anime.nombre}"? Esta acción no se puede deshacer.`)) {
      onDelete(anime.id);
    }
  };

  // Si la CDN original falla (bloqueo de hotlink, red, etc.) intentamos
  // un proxy de imágenes antes del placeholder definitivo.
  const handleImageError = (event, fallbackUrl) => {
    const img = event.currentTarget;
    const original = img.dataset.originalSrc || img.currentSrc || img.src;

    if (img.dataset.fallbackApplied === '1') return;

    if (!original || /placehold\.co|via\.placeholder\.com/.test(original)) {
      img.dataset.fallbackApplied = '1';
      img.src = fallbackUrl;
      return;
    }

    if (img.dataset.proxied !== '1') {
      img.dataset.originalSrc = original;
      img.dataset.proxied = '1';
      img.src = `https://wsrv.nl/?url=${encodeURIComponent(original)}&w=300&h=420&fit=cover`;
      return;
    }

    img.dataset.fallbackApplied = '1';
    img.src = fallbackUrl;
  };

  const handleMenuAction = async (action) => {
    setShowMenu(false);
    await new Promise(resolve => setTimeout(resolve, 50));
    action();
  };

  const getMenuPosition = () => {
    if (!menuButtonRef.current) return { top: 0, left: 0 };
    const rect = menuButtonRef.current.getBoundingClientRect();
    const menuHeight = 200;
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

  // ✨ NUEVO: puede editar si está viendo, pausado, completado O abandonado
  const canEdit = ['viendo', 'pausado', 'completado', 'abandonado'].includes(anime.estado);

  // ========================================
  // VERSIÓN MÓVIL — fila compacta estilo desktop
  // ========================================
  if (isMobile) {
    const ms = {
      row: {
        display: 'flex', alignItems: 'flex-start', gap: '0.85rem',
        padding: '0.8rem 0.85rem', borderBottom: '1px solid var(--border)',
        background: 'var(--surface)'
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
      menuBtn: {
        width: '32px', height: '32px', padding: 0, border: 'none', background: 'transparent',
        cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: 'var(--text-muted)', flexShrink: 0, marginTop: '-0.2rem', marginRight: '-0.2rem'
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
        <div style={ms.row}>
          {/* Portada */}
          <img
            src={anime.imagen_url || 'https://placehold.co/48x68/374151/9ca3af?text=?'}
            alt={anime.nombre}
            style={ms.image}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={(e) => handleImageError(e, 'https://placehold.co/48x68/374151/9ca3af?text=?')}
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
              {!isEditing && (
                <button ref={menuButtonRef} onClick={() => setShowMenu(!showMenu)} style={ms.menuBtn} aria-label="Acciones del anime">
                  <MoreVertical size={19} />
                </button>
              )}
            </div>

            {isEditing ? (
              <>
                <select
                  value={editedData.tipo}
                  onChange={(e) => setEditedData({ ...editedData, tipo: e.target.value })}
                  style={ms.editSelect}
                >
                  {ANIME_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
                {anime.estado !== 'por_ver' && (
                  <div style={{ display: 'flex', gap: '0.15rem' }}>
                    {[1,2,3,4,5].map(n => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setEditedData({ ...editedData, calificacion: n })}
                        style={{ padding: '0.1rem', border: 'none', background: 'transparent', cursor: 'pointer' }}
                        aria-label={`Calificar con ${n} estrella${n === 1 ? '' : 's'}`}
                      >
                        <Star size={18} style={{ fill: n <= (editedData.calificacion || 0) ? 'var(--star)' : 'none', color: n <= (editedData.calificacion || 0) ? 'var(--star)' : 'var(--text-subtle)' }} />
                      </button>
                    ))}
                  </div>
                )}
                <input
                  type="number"
                  value={editedData.capitulos_vistos}
                  onChange={(e) => setEditedData({ ...editedData, capitulos_vistos: parseInt(e.target.value) || 0 })}
                  style={ms.editInput}
                  min="0"
                  placeholder="Capítulos vistos"
                />
                <div style={ms.editActions}>
                  <button
                    onClick={handleCancelEdit}
                    style={{ ...ms.editActionBtn, background: 'var(--surface-2)', color: 'var(--text)', border: '1px solid var(--border)' }}
                  >
                    <X size={14} /> Cancelar
                  </button>
                  <button
                    onClick={handleSaveEdit}
                    style={{ ...ms.editActionBtn, background: 'var(--primary)', color: 'var(--on-primary)' }}
                  >
                    <Save size={14} /> Guardar
                  </button>
                </div>
              </>
            ) : (
              <div style={ms.metaRow}>
                <div style={ms.metaLeft}>
                  <span style={ms.tag}>{anime.tipo}</span>
                  {!isWatching && (
                    <span style={ms.subtext}>{anime.capitulos_vistos} caps</span>
                  )}
                  {['completado', 'abandonado'].includes(anime.estado) && anime.calificacion > 0 && (
                    <div style={ms.stars}>
                      {[1,2,3,4,5].map(n => (
                        <Star key={n} size={12} style={{ fill: n <= anime.calificacion ? 'var(--star)' : 'none', color: n <= anime.calificacion ? 'var(--star)' : 'var(--border-strong)' }} />
                      ))}
                    </div>
                  )}
                </div>

                {isWatching && (
                  <div style={ms.controls}>
                    <button onClick={() => handleUpdateCapitulos(-1)} disabled={updatingCaps} style={{ ...ms.capBtn, opacity: updatingCaps ? 0.5 : 1 }} aria-label="Restar capítulo">
                      <ChevronDown size={17} />
                    </button>
                    <span style={ms.capNum}>{anime.capitulos_vistos}</span>
                    <button onClick={() => handleUpdateCapitulos(1)} disabled={updatingCaps} style={{ ...ms.capBtn, opacity: updatingCaps ? 0.5 : 1 }} aria-label="Sumar capítulo">
                      <ChevronUp size={17} />
                    </button>
                  </div>
                )}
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
                <Edit2 size={16} /> Editar
              </button>
            )}
            <button onClick={() => handleMenuAction(() => setShowDetails(true))}
              style={{ width: '100%', textAlign: 'left', padding: '0.75rem 1rem', border: 'none', background: 'var(--surface)', color: 'var(--text)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}
              onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'}
              onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
              <Tv size={16} /> Streaming y calificaciones
            </button>
            {anime.estado !== 'por_ver' && (
              <button onClick={() => handleMenuAction(() => handleChangeEstado('por_ver'))}
                style={{ width: '100%', textAlign: 'left', padding: '0.75rem 1rem', border: 'none', background: 'var(--surface)', color: 'var(--text)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}
                onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'}
                onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
                <Clock size={16} /> Mover a Por Ver
              </button>
            )}
            {anime.estado !== 'por_ver' && (
              <button onClick={() => window.open(`https://www.google.com/search?q=${encodeURIComponent(anime.nombre + ' anime')}`, '_blank')}
                style={{ width: '100%', textAlign: 'left', padding: '0.75rem 1rem', border: 'none', background: 'var(--surface)', color: 'var(--text)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}
                onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'}
                onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
                🔍 Buscar en Google
              </button>
            )}
            {isWatching && (
              <>
                <button onClick={() => handleMenuAction(() => setShowRating(true))}
                  style={{ width: '100%', textAlign: 'left', padding: '0.75rem 1rem', border: 'none', background: 'var(--surface)', color: 'var(--text)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}
                  onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'}
                  onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
                  <Check size={16} /> Finalizado
                </button>
                <button onClick={() => handleMenuAction(() => handleChangeEstado('abandonado'))}
                  style={{ width: '100%', textAlign: 'left', padding: '0.75rem 1rem', border: 'none', background: 'var(--surface)', color: 'var(--warning)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}
                  onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'}
                  onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
                  <Trash2 size={16} /> Abandonar
                </button>
                <button onClick={() => handleMenuAction(() => handleChangeEstado('pausado'))}
                  style={{ width: '100%', textAlign: 'left', padding: '0.75rem 1rem', border: 'none', background: 'var(--surface)', color: 'var(--warning)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}
                  onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'}
                  onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
                  <PauseCircle size={16} /> Pausar
                </button>
              </>
            )}
            {anime.estado === 'pausado' && (
              <button onClick={() => handleMenuAction(() => handleChangeEstado('viendo'))}
                style={{ width: '100%', textAlign: 'left', padding: '0.75rem 1rem', border: 'none', background: 'var(--surface)', color: 'var(--success)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}
                onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'}
                onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
                <PlayCircle size={16} /> Reanudar
              </button>
            )}
            {anime.estado === 'completado' && (
              <button onClick={() => handleMenuAction(() => handleChangeEstado('viendo', 0))}
                style={{ width: '100%', textAlign: 'left', padding: '0.75rem 1rem', border: 'none', background: 'var(--surface)', color: 'var(--text)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}
                onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'}
                onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
                <PlayCircle size={16} /> Nueva Temporada
              </button>
            )}
            {anime.estado === 'abandonado' && (
              <button onClick={() => handleMenuAction(() => handleChangeEstado('viendo'))}
                style={{ width: '100%', textAlign: 'left', padding: '0.75rem 1rem', border: 'none', background: 'var(--surface)', color: 'var(--text)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}
                onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'}
                onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
                <PlayCircle size={16} /> Retomar
              </button>
            )}
            {anime.estado === 'por_ver' && (
              <button onClick={() => handleMenuAction(() => handleChangeEstado('viendo'))}
                style={{ width: '100%', textAlign: 'left', padding: '0.75rem 1rem', border: 'none', background: 'var(--surface)', color: 'var(--success)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}
                onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'}
                onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
                <PlayCircle size={16} /> Empezar a ver
              </button>
            )}
            <button onClick={() => handleMenuAction(handleDelete)}
              style={{ width: '100%', textAlign: 'left', padding: '0.75rem 1rem', border: 'none', background: 'var(--surface)', color: 'var(--danger)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', borderTop: '1px solid var(--border)', borderBottomLeftRadius: '0.5rem', borderBottomRightRadius: '0.5rem' }}
              onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'}
              onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
              <Trash2 size={16} /> Eliminar
            </button>
          </div>
        )}

        {/* Modal calificación */}
        {showRating && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: '1rem' }}
            onClick={resetRatingModal}>
            <div style={{ background: 'var(--surface)', borderRadius: '0.5rem', padding: '1.5rem', maxWidth: '24rem', width: '100%' }} onClick={(e) => e.stopPropagation()}>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 'bold', marginBottom: '1rem', color: 'var(--text-strong)', textAlign: 'center' }}>Califica "{anime.nombre}"</h3>
              <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem', justifyContent: 'center' }}>
                {[1,2,3,4,5].map(n => (
                  <button key={n} onClick={() => setRating(n)} style={{ padding: '0.5rem', border: 'none', background: 'transparent', cursor: 'pointer' }}>
                    <Star size={36} style={{ fill: n <= rating ? 'var(--star)' : 'none', color: n <= rating ? 'var(--star)' : 'var(--border-strong)' }} />
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button onClick={resetRatingModal} style={{ flex: 1, padding: '0.75rem', background: 'var(--surface-2)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: '0.5rem', fontWeight: '500', cursor: 'pointer' }}>Cancelar</button>
                <button onClick={handleFinish} disabled={rating === 0} style={{ flex: 1, padding: '0.75rem', background: rating === 0 ? 'var(--border-strong)' : 'var(--primary)', color: 'var(--on-primary)', border: 'none', borderRadius: '0.5rem', fontWeight: '500', cursor: rating === 0 ? 'not-allowed' : 'pointer' }}>Finalizar</button>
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
        ? '80px 1fr 150px 150px 120px 100px'
        : '80px 1fr 150px 150px 120px 140px 100px',
      gap: '1rem', padding: '1rem', borderBottom: '1px solid var(--border)',
      alignItems: 'center', background: 'var(--surface)', transition: 'background-color 0.2s'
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
      <div style={styles.row}>
        <div><img src={anime.imagen_url || 'https://placehold.co/70x100/374151/9ca3af?text=Anime'} alt={anime.nombre} style={styles.image} loading="lazy" referrerPolicy="no-referrer" onError={(e) => handleImageError(e, 'https://placehold.co/70x100/374151/9ca3af?text=Anime')} /></div>

        <div>
          {isEditing ? (
            <input type="text" value={editedData.nombre} onChange={(e) => setEditedData({ ...editedData, nombre: e.target.value })} style={styles.input} autoFocus />
          ) : (
            <div style={styles.name}>{anime.nombre}</div>
          )}
        </div>

        {/* FIX CRÍTICO: el select de tipo siempre usa editedData.tipo */}
        <div>
          {isEditing ? (
            <select value={editedData.tipo} onChange={(e) => setEditedData({ ...editedData, tipo: e.target.value })} style={styles.select}>
              {ANIME_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          ) : (
            <span style={styles.tag}>{anime.tipo}</span>
          )}
        </div>

        <div>
          {isEditing ? (
            // ✨ Al editar completado/abandonado, mostrar input de caps también
            <input type="number" value={editedData.capitulos_vistos} onChange={(e) => setEditedData({ ...editedData, capitulos_vistos: parseInt(e.target.value) || 0 })} style={styles.capsInput} min="0" />
          ) : isWatching ? (
            <div style={styles.capitulosControls}>
              <button onClick={() => handleUpdateCapitulos(-1)} disabled={updatingCaps} style={{ ...styles.capitulosButton, opacity: updatingCaps ? 0.5 : 1 }} onMouseOver={(e) => e.target.style.background = 'var(--border)'} onMouseOut={(e) => e.target.style.background = 'transparent'}>
                <ChevronDown size={18} />
              </button>
              <span style={styles.capitulosNumber}>{anime.capitulos_vistos}</span>
              <button onClick={() => handleUpdateCapitulos(1)} disabled={updatingCaps} style={{ ...styles.capitulosButton, opacity: updatingCaps ? 0.5 : 1 }} onMouseOver={(e) => e.target.style.background = 'var(--border)'} onMouseOut={(e) => e.target.style.background = 'transparent'}>
                <ChevronUp size={18} />
              </button>
            </div>
          ) : (
            <span style={{ color: 'var(--text-subtle)', fontSize: '0.875rem' }}>{anime.capitulos_vistos} caps</span>
          )}
        </div>

        <div>
          {anime.estado !== 'por_ver' ? (
            <a href={`https://www.google.com/search?q=${encodeURIComponent(anime.nombre + ' anime')}`} target="_blank" rel="noopener noreferrer" style={styles.link}>🔍 Google</a>
          ) : (
            <span style={{ color: 'var(--text-subtle)', fontSize: '0.875rem' }}>—</span>
          )}
        </div>

        {isNotWatching && (
          <div style={styles.starContainer}>
            {isEditing && anime.estado !== 'por_ver' ? (
              <div style={{ display: 'flex', gap: '0.2rem' }}>
                {[1,2,3,4,5].map(n => (
                  <button key={n} onClick={() => setEditedData({ ...editedData, calificacion: n })} style={{ padding: '0.1rem', border: 'none', background: 'transparent', cursor: 'pointer' }}>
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
                {anime.estado === 'abandonado' ? 'Abandonado' : anime.estado === 'por_ver' ? 'Por ver' : anime.estado === 'pausado' ? 'Pausado' : 'Sin calificar'}
              </span>
            )}
          </div>
        )}

        <div>
          {isEditing ? (
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button onClick={handleSaveEdit} style={{ ...styles.iconButton, background: 'var(--success)', color: 'var(--on-primary)' }}><Save size={16} /></button>
              <button onClick={handleCancelEdit} style={{ ...styles.iconButton, background: 'var(--danger)', color: 'var(--on-primary)' }}><X size={16} /></button>
            </div>
          ) : (
            <button ref={menuButtonRef} onClick={(e) => { e.stopPropagation(); setShowMenu(!showMenu); }} style={styles.menuButton} onMouseOver={(e) => e.target.style.background = 'var(--border)'} onMouseOut={(e) => e.target.style.background = 'transparent'}>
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
              <Edit2 size={16} /> Editar
            </button>
          )}
          <button onClick={() => handleMenuAction(() => setShowDetails(true))} style={menuItemStyle()}
            onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'} onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
            <Tv size={16} /> Streaming y calificaciones
          </button>
          {anime.estado !== 'por_ver' && (
            <button onClick={() => handleMenuAction(() => handleChangeEstado('por_ver'))} style={menuItemStyle()}
              onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'} onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
              <Clock size={16} /> Mover a Por Ver
            </button>
          )}
          {isWatching && (
            <>
              <button onClick={() => handleMenuAction(() => setShowRating(true))} style={menuItemStyle()}
                onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'} onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
                <Check size={16} /> Finalizado
              </button>
              <button onClick={() => handleMenuAction(() => handleChangeEstado('abandonado'))} style={menuItemStyle('var(--warning)')}
                onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'} onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
                <Trash2 size={16} /> Abandonar
              </button>
              <button onClick={() => handleMenuAction(() => handleChangeEstado('pausado'))} style={menuItemStyle('var(--warning)')}
                onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'} onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
                <PauseCircle size={16} /> Pausar
              </button>
            </>
          )}
          {anime.estado === 'pausado' && (
            <button onClick={() => handleMenuAction(() => handleChangeEstado('viendo'))} style={menuItemStyle('var(--success)')}
              onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'} onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
              <PlayCircle size={16} /> Reanudar
            </button>
          )}
          {anime.estado === 'completado' && (
            <button onClick={() => handleMenuAction(() => handleChangeEstado('viendo', 0))} style={menuItemStyle()}
              onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'} onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
              <PlayCircle size={16} /> Nueva Temporada
            </button>
          )}
          {anime.estado === 'abandonado' && (
            <button onClick={() => handleMenuAction(() => handleChangeEstado('viendo'))} style={menuItemStyle()}
              onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'} onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
              <PlayCircle size={16} /> Retomar
            </button>
          )}
          {anime.estado === 'por_ver' && (
            <button onClick={() => handleMenuAction(() => handleChangeEstado('viendo'))} style={menuItemStyle('var(--success)', true)}
              onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'} onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
              <PlayCircle size={16} /> Empezar a ver
            </button>
          )}
          <button onClick={() => handleMenuAction(handleDelete)} style={menuItemStyle('var(--danger)', false, true)}
            onMouseOver={(e) => e.currentTarget.style.background = 'var(--border)'} onMouseOut={(e) => e.currentTarget.style.background = 'var(--surface)'}>
            <Trash2 size={16} /> Eliminar
          </button>
        </div>
      )}

      {/* Modal calificación */}
      {showRating && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }} onClick={resetRatingModal}>
          <div style={{ background: 'var(--surface)', borderRadius: '0.5rem', padding: '1.5rem', maxWidth: '24rem', width: '100%' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 'bold', marginBottom: '1rem', color: 'var(--text-strong)', textAlign: 'center' }}>Califica "{anime.nombre}"</h3>
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem', justifyContent: 'center' }}>
              {[1,2,3,4,5].map(n => (
                <button key={n} onClick={() => setRating(n)} style={{ padding: '0.5rem', border: 'none', background: 'transparent', cursor: 'pointer' }}>
                  <Star size={32} style={{ fill: n <= rating ? 'var(--star)' : 'none', color: n <= rating ? 'var(--star)' : 'var(--border-strong)' }} />
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button onClick={resetRatingModal} style={{ flex: 1, padding: '0.75rem', background: 'var(--surface-2)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: '0.5rem', fontWeight: '500', cursor: 'pointer' }}>Cancelar</button>
              <button onClick={handleFinish} disabled={rating === 0} style={{ flex: 1, padding: '0.75rem', background: rating === 0 ? 'var(--border-strong)' : 'var(--primary)', color: 'var(--on-primary)', border: 'none', borderRadius: '0.5rem', fontWeight: '500', cursor: rating === 0 ? 'not-allowed' : 'pointer' }}>Finalizar</button>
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