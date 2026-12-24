import React, { useEffect, useState } from 'react';
import { X, Crown, Check } from 'lucide-react';
import { billingAPI } from '../services/api';
import useEntitlements from '../hooks/useEntitlements';

const formatPrice = (plan) => {
  if (!plan.precio_centavos) return 'Gratis';
  return `${(plan.precio_centavos / 100).toFixed(2)} ${plan.moneda}`;
};

const PremiumModal = ({ onClose }) => {
  const { entitlements } = useEntitlements();
  const [plans, setPlans] = useState([]);
  const [billingEnabled, setBillingEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    billingAPI.plans()
      .then((data) => {
        if (cancelled) return;
        setPlans(data.plans || []);
        setBillingEnabled(data.billingEnabled === true);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'No se pudieron cargar los planes');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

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
      </div>

      {error && (
        <div style={{ color: 'var(--danger)', fontSize: '0.85rem', marginBottom: '0.75rem' }}>{error}</div>
      )}
      {loading ? (
        <div style={{ color: 'var(--text-subtle)', fontSize: '0.85rem' }}>Cargando planes...</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', marginBottom: '1rem' }}>
          {plans.map((plan) => (
            <div key={plan.code} style={{
              border: '1px solid var(--border)', borderRadius: '0.75rem',
              padding: '0.75rem', background: 'var(--surface)'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                <strong style={{ color: 'var(--text-strong)' }}>{plan.nombre}</strong>
                <span style={{ color: 'var(--text-subtle)', fontSize: '0.82rem' }}>{formatPrice(plan)}</span>
              </div>
              {plan.descripcion && (
                <div style={{ fontSize: '0.78rem', color: 'var(--text-subtle)', marginTop: '0.2rem' }}>
                  {plan.descripcion}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 1rem', fontSize: '0.82rem', color: 'var(--text)' }}>
        {['Sin anuncios', 'Exportación completa de tu lista', 'Calificaciones por temporada y episodio', 'Links de streaming'].map((item) => (
          <li key={item} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.35rem' }}>
            <Check size={14} style={{ color: 'var(--success)' }} /> {item}
          </li>
        ))}
      </ul>

      <button
        type="button"
        disabled
        style={{
          width: '100%', padding: '0.75rem', borderRadius: '0.5rem',
          border: 'none', background: 'var(--border-strong)', color: 'var(--text-subtle)',
          cursor: 'not-allowed', fontWeight: 600
        }}
      >
        {billingEnabled ? 'Checkout no configurado' : 'Pagos próximamente'}
      </button>
      <p style={{ fontSize: '0.75rem', color: 'var(--text-subtle)', margin: '0.5rem 0 0', textAlign: 'center' }}>
        Los pagos están deshabilitados por ahora. Las funciones básicas siguen siendo gratis.
      </p>
    </>
  );
};

export default PremiumModal;
