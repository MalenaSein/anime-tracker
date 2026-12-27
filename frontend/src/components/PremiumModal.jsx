import React, { useEffect, useState } from 'react';
import { X, Crown, Check, Loader2, ExternalLink } from 'lucide-react';
import { billingAPI } from '../services/api';
import useEntitlements from '../hooks/useEntitlements';

const formatPrice = (plan) => {
  if (!plan.precio_centavos) {
    return plan.code === 'premium' ? 'Precio en checkout' : 'Gratis';
  }
  return `${(plan.precio_centavos / 100).toFixed(2)} ${plan.moneda}`;
};

const PremiumModal = ({ onClose }) => {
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
        if (!cancelled) setError(err.message || 'No se pudieron cargar los planes');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  const providerLabel = (name) => (name === 'mercadopago' ? 'Mercado Pago' : 'Stripe');
  const activeProvider = selectedProvider || (providers.find((p) => p.default) || providers[0] || {}).name || '';
  const checkoutReady = billingEnabled && billingConfigured && Boolean(activeProvider);
  const isMercadoPago = activeProvider === 'mercadopago';
  const providerEnv = isMercadoPago ? 'MERCADOPAGO_*' : 'STRIPE_*';
  const disabledReason = !billingEnabled
    ? `Los pagos todavía no están habilitados en el servidor. Activá BILLING_ENABLED=true y configurá el proveedor en Render.`
    : !billingConfigured
      ? `Ningún proveedor de pago está configurado en el servidor (faltan variables ${providerEnv}).`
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
        setError('El servidor no devolvió una URL de pago');
      }
    } catch (err) {
      setError(err.message || 'No se pudo iniciar el pago');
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
    if (isMercadoPago && !window.confirm('¿Cancelar tu suscripción Premium de Mercado Pago?')) {
      return;
    }
    setProcessing('portal');
    try {
      const session = await billingAPI.portal(activeProvider);
      if (session?.url) {
        window.location.href = session.url;
      } else if (session?.cancelled) {
        setNotice(session.message || 'Suscripción cancelada.');
        await refresh();
      } else {
        setError('El servidor no devolvió una URL de gestión');
      }
    } catch (err) {
      setError(err.message || 'No se pudo gestionar la suscripción');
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
        setNotice('Premium activo.');
      } else if (synced?.synced === false) {
        setNotice('Todavía no vemos un pago activo. Si acabás de pagar, esperá unos segundos y reintentá.');
      }
    } catch (err) {
      setError(err.message || 'No se pudo actualizar el estado');
    } finally {
      setProcessing('');
    }
  };

  const premiumPlan = plans.find((plan) => plan.code === 'premium');

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-strong)', fontWeight: 700, fontSize: '1.2rem' }}>
          <Crown size={20} /> Premium
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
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
        Plan actual: <strong>{entitlements.planName}</strong>
        {entitlements.premium ? ' · Premium activo' : ''}
        {entitlements.expiresAt && (
          <div style={{ fontSize: '0.75rem', color: 'var(--text-subtle)', marginTop: '0.2rem' }}>
            Próximo período: {new Date(entitlements.expiresAt).toLocaleDateString('es-AR')}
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
          <div style={{ fontSize: '0.8rem', color: 'var(--text-subtle)', marginBottom: '0.35rem' }}>Método de pago</div>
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
        <div style={{ color: 'var(--text-subtle)', fontSize: '0.85rem' }}>Cargando planes...</div>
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
                  <span style={{ color: 'var(--text-subtle)', fontSize: '0.82rem' }}>{formatPrice(plan)}</span>
                </div>
                {plan.descripcion && (
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-subtle)', marginTop: '0.2rem' }}>
                    {plan.descripcion}
                  </div>
                )}
                {isSelected && (
                  <div style={{ fontSize: '0.7rem', color: 'var(--primary)', fontWeight: 600, marginTop: '0.35rem' }}>
                    Plan seleccionado
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}

      <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 1rem', fontSize: '0.82rem', color: 'var(--text)' }}>
        {['Sin anuncios', 'Exportación completa de tu lista', 'Calificaciones por temporada y episodio', 'Links de streaming'].map((item) => (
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
            {isMercadoPago ? 'Cancelar suscripción' : 'Gestionar suscripción'}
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
            Actualizar estado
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
              ? `Suscribirme${premiumPlan && premiumPlan.precio_centavos ? ` · ${formatPrice(premiumPlan)}` : ''}`
              : billingEnabled
                ? 'Pagos no configurados'
                : 'Pagos próximamente'}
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
            {processing === 'refresh' ? 'Actualizando...' : 'Ya pagué, actualizar estado'}
          </button>
        </div>
      )}
      <p style={{ fontSize: '0.75rem', color: checkoutReady ? 'var(--text-subtle)' : 'var(--danger-text)', margin: '0.5rem 0 0', textAlign: 'center' }}>
        {checkoutReady
          ? isMercadoPago
            ? 'El pago se procesa de forma segura con Mercado Pago. Podés cancelar tu suscripción desde acá.'
            : 'El pago se procesa de forma segura con Stripe. Podés cancelar desde el portal de suscripción.'
          : disabledReason || 'Los pagos están deshabilitados por ahora. Las funciones básicas siguen siendo gratis.'}
      </p>
      <p style={{ fontSize: '0.72rem', color: 'var(--text-subtle)', margin: '0.5rem 0 0', textAlign: 'center' }}>
        Al suscribirte aceptás los{' '}
        <a href={`${process.env.PUBLIC_URL || ''}/terms.html`} target="_blank" rel="noopener noreferrer">Términos y Condiciones</a>
        {' '}y la{' '}
        <a href={`${process.env.PUBLIC_URL || ''}/privacy.html`} target="_blank" rel="noopener noreferrer">Política de Privacidad</a>.
      </p>
    </>
  );
};

export default PremiumModal;
