import React from 'react';

// Portada de anime con cadena de fallback:
// original -> proxy de imágenes -> placeholder.
const buildPlaceholder = (text) => (
  `https://placehold.co/225x350/374151/9ca3af?text=${encodeURIComponent(text || 'Anime')}`
);

const handleImageError = (event, fallbackUrl) => {
  const img = event.currentTarget;
  const original = img.dataset.originalSrc || img.src;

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

const AnimeCover = ({ src, alt, fallbackText = 'Anime', onError, ...rest }) => {
  const fallbackUrl = buildPlaceholder(fallbackText);

  const handleError = (event) => {
    handleImageError(event, fallbackUrl);
    if (typeof onError === 'function') onError(event);
  };

  return (
    <img
      src={src || fallbackUrl}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={handleError}
      {...rest}
    />
  );
};

export default AnimeCover;
