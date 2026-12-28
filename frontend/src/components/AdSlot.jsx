import React, { useEffect, useState } from 'react';
import { adsAPI } from '../services/api';
import { useI18n } from '../i18n';

const AdSlot = ({ slot = 'default', entitlements }) => {
  const { t } = useI18n();
  const [ad, setAd] = useState(null);
  const [needsConsent, setNeedsConsent] = useState(false);
  const [dismissedConsent, setDismissedConsent] = useState(false);
  const [saving, setSaving] = useState(false);

  const adsEnabled = Boolean(entitlements?.adsEnabled);

  const loadAd = async () => {
    try {
      const data = await adsAPI.getForSlot(slot);
      setAd(data.ad || null);
      setNeedsConsent(Boolean(data.needsConsent));
    } catch {
      setAd(null);
    }
  };

  useEffect(() => {
    if (!adsEnabled) return undefined;
    let cancelled = false;
    setDismissedConsent(false);
    (async () => {
      try {
        const data = await adsAPI.getForSlot(slot);
        if (cancelled) return;
        setAd(data.ad || null);
        setNeedsConsent(Boolean(data.needsConsent));
      } catch {
        if (!cancelled) setAd(null);
      }
    })();
    return () => { cancelled = false; };
  }, [adsEnabled, slot]);

  if (!adsEnabled) return null;

  const handleAccept = async () => {
    setSaving(true);
    try {
      await adsAPI.setConsent(true);
      setNeedsConsent(false);
      await loadAd();
    } catch {
      setDismissedConsent(true);
    } finally {
      setSaving(false);
    }
  };

  if (needsConsent && !dismissedConsent) {
    return (
      <aside className="ad-slot" data-slot={slot} aria-label={t('ads.label')}>
        <span className="ad-slot-label">{t('ads.label')}</span>
        <div className="ad-slot-content" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', alignItems: 'center' }}>
          <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-subtle)', textAlign: 'center' }}>
            {t('ads.consentText')}
          </p>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button type="button" onClick={handleAccept} disabled={saving}>
              {saving ? t('common.saving') : t('ads.allow')}
            </button>
            <button type="button" onClick={() => setDismissedConsent(true)} disabled={saving}>
              {t('ads.notNow')}
            </button>
          </div>
        </div>
      </aside>
    );
  }

  if (!ad) return null;

  return (
    <aside className="ad-slot" data-slot={slot} aria-label={t('ads.label')}>
      <span className="ad-slot-label">{t('ads.label')}</span>
      <a
        className="ad-slot-content"
        href={ad.click_url}
        target="_blank"
        rel="noopener noreferrer nofollow sponsored"
        style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', textDecoration: 'none', color: 'inherit' }}
      >
        {ad.image_url && (
          <img
            src={ad.image_url}
            alt=""
            style={{ width: '100%', maxHeight: '160px', objectFit: 'cover', borderRadius: '0.5rem' }}
          />
        )}
        <strong style={{ fontSize: '0.9rem' }}>{ad.title}</strong>
        {ad.body && <span style={{ fontSize: '0.8rem', color: 'var(--text-subtle)' }}>{ad.body}</span>}
      </a>
    </aside>
  );
};

export default AdSlot;
