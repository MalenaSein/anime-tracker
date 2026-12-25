const db = require('../config/database');

const MAX_IMPRESSIONS_PER_DAY = Number(process.env.ADS_MAX_IMPRESSIONS_PER_DAY) || 6;

async function hasAdsConsent(userId) {
  const [rows] = await db.query(
    'SELECT ads_consent FROM user_profiles WHERE user_id = ? LIMIT 1',
    [userId]
  );
  return Boolean(rows[0]?.ads_consent);
}

async function setAdsConsent(userId, consent) {
  // El perfil puede no existir todavía; el INSERT IGNORE asegura la fila.
  await db.query('INSERT IGNORE INTO user_profiles (user_id) VALUES (?)', [userId]);
  await db.query('UPDATE user_profiles SET ads_consent = ? WHERE user_id = ?', [consent, userId]);
  return consent;
}

async function countImpressionsLastDay(userId) {
  const [rows] = await db.query(
    `SELECT COUNT(*) AS total FROM ad_impressions
     WHERE user_id = ? AND created_at > (NOW() - INTERVAL 1 DAY)`,
    [userId]
  );
  return Number(rows[0]?.total) || 0;
}

async function pickCampaign(slot) {
  const [rows] = await db.query(
    `SELECT id, title, body, image_url, click_url
     FROM ad_campaigns
     WHERE active = TRUE
       AND (slot = ? OR slot = 'all')
       AND (starts_at IS NULL OR starts_at <= NOW())
       AND (ends_at IS NULL OR ends_at >= NOW())
     ORDER BY weight DESC, RAND()
     LIMIT 1`,
    [slot]
  );
  return rows[0] || null;
}

async function recordImpression(campaignId, userId) {
  await db.query(
    'INSERT INTO ad_impressions (campaign_id, user_id) VALUES (?, ?)',
    [campaignId, userId]
  );
}

// Devuelve la publicidad a mostrar para un slot. `entitlements.adsEnabled`
// ya contempla que el usuario no sea Premium y que los anuncios estén activos.
async function getAdForSlot({ userId, slot }) {
  if (!(await hasAdsConsent(userId))) {
    return { ad: null, needsConsent: true, capped: false };
  }

  if ((await countImpressionsLastDay(userId)) >= MAX_IMPRESSIONS_PER_DAY) {
    return { ad: null, needsConsent: false, capped: true };
  }

  const campaign = await pickCampaign(slot);
  if (!campaign) {
    return { ad: null, needsConsent: false, capped: false };
  }

  await recordImpression(campaign.id, userId);
  return { ad: campaign, needsConsent: false, capped: false };
}

module.exports = {
  MAX_IMPRESSIONS_PER_DAY,
  hasAdsConsent,
  setAdsConsent,
  countImpressionsLastDay,
  pickCampaign,
  recordImpression,
  getAdForSlot
};
