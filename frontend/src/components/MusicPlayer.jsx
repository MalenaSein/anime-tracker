import React, { useState, useRef, useEffect } from 'react';
import { Music2, ChevronDown, ChevronUp, X, GripVertical } from 'lucide-react';
import { useI18n } from '../i18n';

const PLAYLIST_ID = 'PLJHTiHdYy2pemxy_JEZaILyS83E9FPOJo';

function clampPosition(x, y, isMinimized) {
  const width = Math.min(320, window.innerWidth);
  const height = isMinimized ? 56 : Math.min(width * 0.5625 + 56, window.innerHeight);
  return {
    x: Math.max(0, Math.min(x, Math.max(0, window.innerWidth - width))),
    y: Math.max(0, Math.min(y, Math.max(0, window.innerHeight - height)))
  };
}

const MusicPlayer = () => {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [pos, setPos] = useState({ x: null, y: null });
  const [dragging, setDragging] = useState(false);
  const dragOffset = useRef({ x: 0, y: 0 });

  // Set default position bottom-right on mount (clampeada a la pantalla)
  useEffect(() => {
    const width = Math.min(320, window.innerWidth);
    setPos(clampPosition(
      Math.max(0, window.innerWidth - width - 20),
      Math.max(0, window.innerHeight - 100),
      false
    ));
  }, []);

  // Recalcular posición al redimensionar para que no quede fuera de pantalla
  useEffect(() => {
    const handleResize = () => {
      setPos((prev) => (prev.x === null ? prev : clampPosition(prev.x, prev.y, minimized)));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [minimized]);

  useEffect(() => {
    setPos((prev) => (prev.x === null ? prev : clampPosition(prev.x, prev.y, minimized)));
  }, [minimized, open]);

  // Drag logic
  const onMouseDown = (e) => {
    if (e.target.closest('button') || e.target.closest('iframe')) return;
    setDragging(true);
    dragOffset.current = {
      x: e.clientX - pos.x,
      y: e.clientY - pos.y
    };
    e.preventDefault();
  };

  const onTouchStart = (e) => {
    if (e.target.closest('button') || e.target.closest('iframe')) return;
    setDragging(true);
    const t = e.touches[0];
    dragOffset.current = {
      x: t.clientX - pos.x,
      y: t.clientY - pos.y
    };
  };

  useEffect(() => {
    const onMouseMove = (e) => {
      if (!dragging) return;
      setPos(clampPosition(e.clientX - dragOffset.current.x, e.clientY - dragOffset.current.y, minimized));
    };
    const onTouchMove = (e) => {
      if (!dragging) return;
      const t = e.touches[0];
      setPos(clampPosition(t.clientX - dragOffset.current.x, t.clientY - dragOffset.current.y, minimized));
    };
    const onUp = () => setDragging(false);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('touchmove', onTouchMove);
    window.addEventListener('touchend', onUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onUp);
    };
  }, [dragging, minimized]);

  // URL fija - el autoplay lo maneja el usuario desde el player
  const embedUrl = `https://www.youtube.com/embed/videoseries?list=${PLAYLIST_ID}&autoplay=1&enablejsapi=1`;

  if (pos.x === null) return null;

  return (
    <>
      {/* Floating pill button when closed */}
      {!open && (
        <button
          onClick={() => setOpen(true)}
          style={{
            position: 'fixed',
            bottom: 'var(--music-fab-bottom, 1rem)',
            right: 'var(--music-fab-right, 1rem)',
            zIndex: 850,
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            background: 'var(--surface)',
            border: '1px solid rgba(var(--primary-rgb),0.4)',
            borderRadius: '2rem',
            padding: '0.6rem 1.1rem',
            color: 'var(--primary)',
            cursor: 'pointer',
            fontSize: '0.85rem',
            fontWeight: '600',
            boxShadow: 'var(--shadow-md)',
            transition: 'all 0.2s',
            letterSpacing: '0.03em',
          }}
          onMouseOver={e => e.currentTarget.style.boxShadow = '0 4px 32px rgba(var(--primary-rgb),0.5)'}
          onMouseOut={e => e.currentTarget.style.boxShadow = '0 4px 24px rgba(var(--primary-rgb),0.3)'}
        >
          <Music2 size={16} style={{ animation: 'music-pulse 2s ease-in-out infinite' }} />
          <span>{t('music.open')}</span>
          <style>{`
            @keyframes music-pulse {
              0%, 100% { transform: scale(1); opacity: 1; }
              50% { transform: scale(1.15); opacity: 0.8; }
            }
          `}</style>
        </button>
      )}

      {/* Player window */}
      {open && (
        <div
          style={{
            position: 'fixed',
            left: pos.x,
            top: pos.y,
            zIndex: 850,
            width: Math.min(320, window.innerWidth),
            background: 'var(--surface)',
            border: '1px solid rgba(var(--primary-rgb),0.35)',
            borderRadius: '1rem',
            boxShadow: 'var(--shadow-md)',
            overflow: 'hidden',
            userSelect: 'none',
          }}
        >
          {/* Header / drag handle */}
          <div
            onMouseDown={onMouseDown}
            onTouchStart={onTouchStart}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.6rem 0.75rem',
              cursor: dragging ? 'grabbing' : 'grab',
              touchAction: 'none',
              background: 'rgba(var(--primary-rgb),0.08)',
              borderBottom: minimized ? 'none' : '1px solid rgba(var(--primary-rgb),0.15)',
            }}
          >
            <GripVertical size={14} style={{ color: 'var(--primary)', flexShrink: 0 }} />
            <Music2 size={14} style={{ color: 'var(--primary)', flexShrink: 0 }} />
            <span style={{
              flex: 1, color: 'var(--primary)', fontSize: '0.8rem', fontWeight: '600',
              letterSpacing: '0.05em', textTransform: 'uppercase'
            }}>
              {t('music.playlist')}
            </span>
            <button
              onClick={() => setMinimized(m => !m)}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--primary)', padding: '0.15rem', display: 'flex' }}
              title={minimized ? t('music.expand') : t('music.minimize')}
              aria-label={minimized ? t('music.expandLabel') : t('music.minimizeLabel')}
            >
              {minimized ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
            <button
              onClick={() => setOpen(false)}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--primary)', padding: '0.15rem', display: 'flex' }}
              title={t('common.close')}
              aria-label={t('music.closeLabel')}
            >
              <X size={16} />
            </button>
          </div>

          {/* El iframe sigue montado al minimizar (display:none) para no cortar
              la reproducción; se desmonta solo al cerrar el reproductor. */}
          <div style={{
            position: 'relative', width: '100%', paddingBottom: '56.25%',
            display: minimized ? 'none' : 'block'
          }}>
            <iframe
              src={embedUrl}
              title={t('music.frameTitle')}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              style={{
                position: 'absolute', top: 0, left: 0,
                width: '100%', height: '100%',
                border: 'none',
              }}
            />
          </div>
        </div>
      )}
    </>
  );
};

export default MusicPlayer;