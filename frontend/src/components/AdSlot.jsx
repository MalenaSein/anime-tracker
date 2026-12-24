import React from 'react';

const AdSlot = ({ slot = 'default', entitlements }) => {
  if (!entitlements?.adsEnabled) return null;

  return (
    <aside className="ad-slot" data-slot={slot} aria-label="Publicidad">
      <span className="ad-slot-label">Publicidad</span>
      <div className="ad-slot-content">Espacio publicitario</div>
    </aside>
  );
};

export default AdSlot;
