import React, { useEffect, useRef } from 'react';
import { useI18n } from '../i18n';

const AD_CLIENT = 'ca-pub-2983536357471198';
const AD_SLOT = '5529243284';
const AD_LAYOUT_KEY = '-fb+5w+4e-db+86';

// Anuncio in-feed que se intercala entre los animes de la lista (desktop y
// mobile). El contenedor es de altura variable, como pide Google. Nunca se
// muestra a usuarios Premium.
const InlineAd = ({ entitlements }) => {
  const { t } = useI18n();
  const insRef = useRef(null);

  const hidden = !entitlements?.adsEnabled;

  useEffect(() => {
    if (hidden) return;
    const ins = insRef.current;
    if (!ins || ins.dataset.adsbygoogleStatus) return;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // AdSense todavía no cargó; se reintenta en el próximo montaje.
    }
  }, [hidden]);

  if (hidden) return null;

  return (
    <div className="ad-inline" aria-label={t('ads.label')}>
      <span className="ad-slot-label">{t('ads.label')}</span>
      <ins
        ref={insRef}
        className="adsbygoogle"
        style={{ display: 'block' }}
        data-ad-format="fluid"
        data-ad-layout-key={AD_LAYOUT_KEY}
        data-ad-client={AD_CLIENT}
        data-ad-slot={AD_SLOT}
      />
    </div>
  );
};

export default InlineAd;
