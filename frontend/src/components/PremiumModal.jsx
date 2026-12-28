import React, { useEffect, useState } from 'react';
import { X, Crown, Check, Loader2, ExternalLink } from 'lucide-react';
import { billingAPI } from '../services/api';
import useEntitlements from '../hooks/useEntitlements';
import { useI18n } from '../i18n';

const formatPrice = (plan, t) => {
  if (!plan.precio_centavos) {
    return plan.code === 'premium' ? t('premium.priceCheckout') : t('premium.free');
  }
  return `${(plan.precio_centavos / 100).toFixed(2)} ${plan.moneda}`;
};

const PremiumModal = ({ onClose }) => {
  const { t, formatDate } = useI18n();
  const { entitlements, refresh } = useEntitlements();
  const [plans, setPlans] = useState([]);
  const [billingEnabled, setBillingEnabled] = useState(false);
  const [billingConfigured, setBillingConfigured] = useState(false);
  const [providers, setProviders] = useState([]);
  const [selectedProvider, setSelectedProvider] = useState('');
  const [selectedPlan, setSelectedPlan] = useState('premium');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [processing, setProcessing] = useState('');

  useEffect(() => {
    let cancelled = false;
    billingAPI.plans()
      .then((data) => {
        if (cancelled) return;
        setPlans(data.plans || []);
        setBillingEnabled(data.billingEnabled === true);
        setBillingConfigured(data.billingConfigured === true);
        const list = Array.isArray(data.billingProviders) && data.billingProviders.length > 0
          ? data.billingProviders
          : (data.billingProvider ? [{ name: data.billingProvider, default: true }] : []);
        setProviders(list);
        setSelectedProvider((list.find((p) => p.default) || list[0] || {}).name || '');
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || t('premium.loadError'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [t]);

  const providerLabel = (name) => (name === 'mercadopago' ? 'Mercado Pago' : 'Stripe');
  const activeProvider = selectedProvider || (providers.find((p) => p.default) || providers[0] || {}).name || '';
  const checkoutReady = billingEnabled && billingConfigured && Boolean(activeProvider);
  const isMercadoPago = activeProvider === 'mercadopago';
  const providerEnv = isMercadoPago ? 'MERCADOPAGO_*' : 'STRIPE_*';
  const disabledReason = !billingEnabled
    ? t('premium.disabledNotEnabled')
    : !billingConfigured
      ? t('premium.disabledNotConfigured', { env: providerEnv })
      : '';

  const handleCheckout = async (planCode = selectedPlan) => {
    setError('');
    setNotice('');
    if (!checkoutReady) {
      setError(disabledReason);
      return;
    }
    setProcessing('checkout');
    try {
      const session = await billingAPI.checkout(planCode, activeProvider);
      if (session?.url) {
        window.location.href = session.url;
      } else {
        setError(t('premium.noCheckoutUrl'));
      }
    } catch (err) {
      setError(err.message || t('premium.checkoutError'));
    } finally {
      setProcessing('');
    }
  };

  const handleSelectPlan = (plan) => {
    if (plan.code !== 'premium' || entitlements.premium) return;
    setSelectedPlan(plan.code);
    if (!checkoutReady) {
      setError(disabledReason);
      return;
    }
    handleCheckout(plan.code);
  };

  const handlePortal = async () => {
    setError('');
    setNotice('');
    if (isMercadoPago && !window.confirm(t('premium.confirmCancel'))) {
      return;
    }
    setProcessing('portal');
    try {
      const session = await billingAPI.portal(activeProvider);
      if (session?.url) {
        window.location.href = session.url;
      } else if (session?.cancelled) {
        setNotice(session.message || t('premium.cancelled'));
        await refresh();
      } else {
        setError(t('premium.noPortalUrl'));
      }
    } catch (err) {
      setError(err.message || t('premium.manageError'));
    } finally {
      setProcessing('');
    }
  };

  const handleRefresh = async () => {
    setError('');
    setNotice('');
    setProcessing('refresh');
    try {
      // Si el webhook se perdió, esto consulta el estado real al proveedor de pagos.
      const synced = await billingAPI.sync(activeProvider || undefined).catch(() => null);
      const next = await refresh();
      if (next?.premium) {
        setNotice(t('premium.premiumActive'));
      } else if (synced?.synced === false) {
        setNotice(t('premium.noActivePayment'));
      }
    } catch (err) {
      setError(err.message || t('premium.refreshError'));
    } finally {
      setProcessing('');
    }
  };

  const premiumPlan = plans.find((plan) => plan.code === 'premium');
  const features = [
    t('premium.features.noAds'),
    t('premium.features.export'),
    t('premium.features.ratings'),
    t('premium.features.streaming')
  ];

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-strong)', fontWeight: 700, fontSize: '1.2rem' }}>
          <Crown size={20} /> {t('premium.title')}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex' }}
        >
          <X size={20} />
        </button>
      </div>

      <div style={{
        background: 'var(--sunken)', border: '1px solid var(--border)',
        borderRadius: '0.75rem', padding: '0.75rem', marginBottom: '1rem',
        fontSize: '0.85rem', color: 'var(--text)'
      }}>
        {t('premium.currentPlan')} <strong>{entitlements.planName}</strong>
        {entitlements.premium ? ` · ${t('premium.active')}` : ''}
        {entitlements.expiresAt && (
          <div style={{ fontSize: '0.75rem', color: 'var(--text-subtle)', marginTop: '0.2rem' }}>
            {t('premium.nextPeriod', { date: formatDate(entitlements.expiresAt) })}
          </div>
        )}
      </div>

      {error && (
        <div role="alert" style={{ color: 'var(--danger)', fontSize: '0.85rem', marginBottom: '0.75rem' }}>{error}</div>
      )}
      {notice && (
        <div role="status" style={{ color: 'var(--success)', fontSize: '0.85rem', marginBottom: '0.75rem' }}>{notice}</div>
      )}

      {providers.length > 1 && !entitlements.premium && (
        <div style={{ marginBottom: '1rem' }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-subtle)', marginBottom: '0.35rem' }}>{t('premium.paymentMethod')}</div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            {providers.map((p) => (
              <button
                key={p.name}
                type="button"
                onClick={() => setSelectedProvider(p.name)}
                aria-pressed={activeProvider === p.name}
                style={{
                  flex: 1, padding: '0.5rem', borderRadius: '0.5rem', cursor: 'pointer', fontWeight: 600,
                  border: `1px solid ${activeProvider === p.name ? 'var(--primary)' : 'var(--border)'}`,
                  background: activeProvider === p.name ? 'var(--primary-soft)' : 'var(--surface)',
                  color: 'inherit'
                }}
              >
                {providerLabel(p.name)}
              </button>
            ))}
          </div>
        </div>
      )}

      {loading ? (
        <div style={{ color: 'var(--text-subtle)', fontSize: '0.85rem' }}>{t('premium.loadingPlans')}</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', marginBottom: '1rem' }}>
          {plans.map((plan) => {
            const selectable = plan.code === 'premium' && !entitlements.premium;
            const isSelected = selectable && selectedPlan === plan.code;
            return (
              <button
                key={plan.code}
                type="button"
                onClick={() => handleSelectPlan(plan)}
                disabled={!selectable}
                aria-pressed={isSelected}
                style={{
                  border: `1px solid ${isSelected ? 'var(--primary)' : 'var(--border)'}`,
                  borderRadius: '0.75rem',
                  padding: '0.75rem',
                  background: isSelected ? 'var(--primary-soft)' : 'var(--surface)',
                  color: 'inherit',
                  textAlign: 'left',
                  cursor: selectable ? 'pointer' : 'default',
                  width: '100%'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                  <strong style={{ color: 'var(--text-strong)' }}>{plan.nombre}</strong>
                  <span style={{ color: 'var(--text-subtle)', fontSize: '0.82rem' }}>{formatPrice(plan, t)}</span>
                </div>
                {plan.descripcion && (
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-subtle)', marginTop: '0.2rem' }}>
                    {plan.descripcion}
                  </div>
                )}
                {isSelected && (
                  <div style={{ fontSize: '0.7rem', color: 'var(--primary)', fontWeight: 600, marginTop: '0.35rem' }}>
                    {t('premium.selected')}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}

      <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 1rem', fontSize: '0.82rem', color: 'var(--text)' }}>
        {features.map((item) => (
          <li key={item} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.35rem' }}>
            <Check size={14} style={{ color: 'var(--success)' }} /> {item}
          </li>
        ))}
      </ul>

      {entitlements.premium ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <button
            type="button"
            onClick={handlePortal}
            disabled={!checkoutReady || processing === 'portal'}
            style={{
              width: '100%', padding: '0.75rem', borderRadius: '0.5rem',
              border: 'none', background: !checkoutReady ? 'var(--border-strong)' : 'var(--primary)',
              color: !checkoutReady ? 'var(--text-subtle)' : 'var(--on-primary)',
              cursor: !checkoutReady ? 'not-allowed' : 'pointer', fontWeight: 600,
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem'
            }}
          >
            {processing === 'portal' ? <Loader2 size={16} /> : <ExternalLink size={16} />}
            {isMercadoPago ? t('premium.cancelSubscription') : t('premium.manageSubscription')}
          </button>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={processing === 'refresh'}
            style={{
              width: '100%', padding: '0.55rem', borderRadius: '0.5rem',
              border: '1px solid var(--border)', background: 'var(--surface-2)',
              color: 'var(--text)', cursor: 'pointer', fontSize: '0.8rem'
            }}
          >
            {t('premium.refreshStatus')}
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <button
            type="button"
            onClick={() => handleCheckout()}
            disabled={!checkoutReady || processing === 'checkout'}
            style={{
              width: '100%', padding: '0.75rem', borderRadius: '0.5rem',
              border: 'none', background: checkoutReady ? 'var(--primary)' : 'var(--border-strong)',
              color: checkoutReady ? 'var(--on-primary)' : 'var(--text-subtle)',
              cursor: checkoutReady ? 'pointer' : 'not-allowed', fontWeight: 600,
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem'
            }}
          >
            {processing === 'checkout' && <Loader2 size={16} />}
            {checkoutReady
              ? `${t('premium.subscribe')}${premiumPlan && premiumPlan.precio_centavos ? ` · ${formatPrice(premiumPlan, t)}` : ''}`
              : billingEnabled
                ? t('premium.notConfigured')
                : t('premium.comingSoon')}
          </button>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={processing === 'refresh'}
            style={{
              width: '100%', padding: '0.55rem', borderRadius: '0.5rem',
              border: '1px solid var(--border)', background: 'var(--surface-2)',
              color: 'var(--text)', cursor: 'pointer', fontSize: '0.8rem'
            }}
          >
            {processing === 'refresh' ? t('premium.refreshing') : t('premium.paidRefresh')}
          </button>
        </div>
      )}
      <p style={{ fontSize: '0.75rem', color: checkoutReady ? 'var(--text-subtle)' : 'var(--danger-text)', margin: '0.5rem 0 0', textAlign: 'center' }}>
        {checkoutReady
          ? isMercadoPago
            ? t('premium.secureMp')
            : t('premium.secureStripe')
          : disabledReason || t('premium.disabledFallback')}
      </p>
      <p style={{ fontSize: '0.72rem', color: 'var(--text-subtle)', margin: '0.5rem 0 0', textAlign: 'center' }}>
        {t('premium.termsPre')}{' '}
        <a href={`${process.env.PUBLIC_URL || ''}/terms.html`} target="_blank" rel="noopener noreferrer">{t('premium.terms')}</a>
        {' '}{t('premium.and')}{' '}
        <a href={`${process.env.PUBLIC_URL || ''}/privacy.html`} target="_blank" rel="noopener noreferrer">{t('premium.privacy')}</a>.
      </p>
    </>
  );
};

export default PremiumModal;
