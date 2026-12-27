import { useEffect, useRef } from 'react';

// Accesibilidad base para overlays modales: cierra con Escape, atrapa el foco
// dentro del contenedor (Tab/Shift+Tab) y lo devuelve al elemento que abrió el
// modal cuando se desmonta.
//
// Uso:
//   const containerRef = useModal(onClose);
//   ...
//   <div ref={containerRef} role="dialog" aria-modal="true">...</div>
const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])'
].join(',');

function getFocusable(container) {
  if (!container) return [];
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR));
}

const useModal = (onClose, { enabled = true } = {}) => {
  const containerRef = useRef(null);

  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return undefined;

    const previouslyFocused = document.activeElement;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        if (onClose) {
          event.stopPropagation();
          onClose();
        }
        return;
      }

      if (event.key !== 'Tab') return;

      const container = containerRef.current;
      if (!container) return;

      const focusable = getFocusable(container);
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
        previouslyFocused.focus();
      }
    };
  }, [enabled, onClose]);

  return containerRef;
};

export default useModal;
