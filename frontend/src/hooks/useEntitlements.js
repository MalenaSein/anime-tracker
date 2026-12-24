import { useEffect, useState } from 'react';
import { billingAPI } from '../services/api';

const DEFAULT_ENTITLEMENTS = {
  plan: 'free',
  planName: 'Gratis',
  premium: false,
  adsEnabled: false,
  ads: { enabled: false },
  billingEnabled: false,
  expiresAt: null,
  features: {
    export: true,
    granularRatings: true,
    streamingLinks: true,
    adsFree: false
  }
};

const useEntitlements = () => {
  const [entitlements, setEntitlements] = useState(DEFAULT_ENTITLEMENTS);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    billingAPI.me()
      .then((data) => {
        if (!cancelled) setEntitlements({ ...DEFAULT_ENTITLEMENTS, ...data });
      })
      .catch(() => {
        // Si falla, se mantienen los defaults (gratis, sin anuncios).
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, []);

  return { entitlements, loading };
};

export default useEntitlements;
