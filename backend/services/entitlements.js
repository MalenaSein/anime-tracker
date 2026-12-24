const db = require('../config/database');

function isBillingEnabled() {
  return process.env.BILLING_ENABLED === 'true';
}

function isAdsEnabled() {
  return process.env.ADS_ENABLED === 'true';
}

async function getEntitlements(userId) {
  const billingEnabled = isBillingEnabled();
  let planCode = 'free';
  let planName = 'Gratis';
  let premium = false;
  let expiresAt = null;

  if (billingEnabled) {
    const [rows] = await db.query(
      `SELECT p.code, p.nombre, s.current_period_end
       FROM subscriptions s
       JOIN plans p ON p.id = s.plan_id
       WHERE s.user_id = ?
         AND s.status IN ('active', 'trialing')
         AND (s.current_period_end IS NULL OR s.current_period_end > NOW())
       ORDER BY FIELD(p.code, 'premium', 'free'), s.id DESC
       LIMIT 1`,
      [userId]
    );
    if (rows.length > 0) {
      planCode = rows[0].code;
      planName = rows[0].nombre;
      premium = planCode === 'premium';
      expiresAt = rows[0].current_period_end || null;
    }
  }

  const adsEnabled = isAdsEnabled() && !premium;

  return {
    plan: planCode,
    planName,
    premium,
    adsEnabled,
    ads: { enabled: adsEnabled },
    billingEnabled,
    expiresAt,
    features: {
      export: true,
      granularRatings: true,
      streamingLinks: true,
      adsFree: premium
    }
  };
}

module.exports = { getEntitlements, isBillingEnabled, isAdsEnabled };
