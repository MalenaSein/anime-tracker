import { useEffect, useRef } from 'react';

const DESKTOP_QUERY = '(min-width: 768px)';

export function isDesktop() {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia(DESKTOP_QUERY).matches;
  }
  return window.innerWidth >= 768;
}

const useAutoFocusDesktop = () => {
  const ref = useRef(null);

  useEffect(() => {
    if (isDesktop() && ref.current) {
      ref.current.focus();
    }
  }, []);

  return ref;
};

export default useAutoFocusDesktop;
