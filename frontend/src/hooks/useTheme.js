import { useEffect, useState } from 'react';

const THEME_EVENT = 'themechange';

export const getTheme = () => {
  const attr = document.documentElement.getAttribute('data-theme');
  if (attr === 'light' || attr === 'dark') return attr;
  try {
    const stored = localStorage.getItem('theme');
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // localStorage puede no estar disponible
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
};

export const applyTheme = (theme) => {
  document.documentElement.setAttribute('data-theme', theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', theme === 'dark' ? '#151112' : '#f4eee4');
  }
};

export const useTheme = () => {
  const [theme, setThemeState] = useState(getTheme);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    const handleExternal = (event) => {
      if (event.detail === 'light' || event.detail === 'dark') {
        setThemeState(event.detail);
      }
    };
    window.addEventListener(THEME_EVENT, handleExternal);
    return () => window.removeEventListener(THEME_EVENT, handleExternal);
  }, []);

  const setTheme = (next) => {
    if (next !== 'light' && next !== 'dark') return;
    applyTheme(next);
    try {
      localStorage.setItem('theme', next);
    } catch {
      // ignorar cuota o modo privado
    }
    window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: next }));
    setThemeState(next);
  };

  const toggleTheme = () => setTheme(theme === 'dark' ? 'light' : 'dark');

  return { theme, toggleTheme, setTheme };
};
