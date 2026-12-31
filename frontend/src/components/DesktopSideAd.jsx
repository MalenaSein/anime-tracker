import React, { useEffect, useRef } from 'react';
import { useI18n } from '../i18n';

const AD_CLIENT = 'ca-pub-2983536357471198';
const AD_SLOT = '9224055061';

// Riel de publicidad a la izquierda. Solo se muestra en pantallas anchas (lo
// controla el CSS: `.ad-rail--auth` desde 1024px, `.ad-rail--app` desde 1660px)
// para no tapar el contenido. Nunca se muestra a usuarios Premium.
const DesktopSideAd = ({ variant = 'app', entitlements }) => {
  const { t } = useI18n();
  const insRef = useRef(null);

  const hidden = Boolean(entitlements) && !entitlements.adsEnabled;

  useEffect(() => {
    if (hidden) return;
    const ins = insRef.current;
    // Evita re-pushear el mismo nodo (AdSense lo marca al procesarlo).
    if (!ins || ins.dataset.adsbygoogleStatus) return;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // AdSense todavía no cargó; se reintenta en el próximo montaje.
    }
  }, [hidden]);

  if (hidden) return null;

  return (
    <div className={`ad-rail ad-rail--${variant}`} aria-label={t('ads.label')}>
      <span className="ad-rail-label">{t('ads.label')}</span>
      <ins
        ref={insRef}
        className="adsbygoogle"
        style={{ display: 'block' }}
        data-ad-client={AD_CLIENT}
        data-ad-slot={AD_SLOT}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </div>
  );
};

export default DesktopSideAd;
