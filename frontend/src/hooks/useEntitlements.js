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

  const refresh = async () => {
    try {
      const data = await billingAPI.me();
      const next = { ...DEFAULT_ENTITLEMENTS, ...data };
      setEntitlements(next);
      return next;
    } catch {
      // Si falla, se mantienen los defaults (gratis, sin anuncios).
      return null;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  return { entitlements, loading, refresh };
};

export default useEntitlements;
