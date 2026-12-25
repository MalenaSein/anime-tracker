const { isNonEmptyString } = require('../utils/validation');
const { sendDbErrorOr500 } = require('../utils/dbErrors');
const { getEntitlements } = require('../services/entitlements');
const adsService = require('../services/adsService');
const logger = require('../utils/logger');

const SLOT_MAX_LENGTH = 40;

exports.getAd = async (req, res) => {
  try {
    const slot = typeof req.params.slot === 'string' ? req.params.slot.trim() : '';
    if (!isNonEmptyString(slot) || slot.length > SLOT_MAX_LENGTH) {
      return res.status(400).json({ error: 'Slot de publicidad inválido' });
    }

    const entitlements = await getEntitlements(req.user.id);
    if (!entitlements.adsEnabled) {
      return res.json({
        ad: null,
        adsEnabled: false,
        reason: entitlements.premium ? 'premium' : 'disabled'
      });
    }

    const result = await adsService.getAdForSlot({ userId: req.user.id, slot });
    res.json({ adsEnabled: true, ...result });
  } catch (error) {
    logger.error('❌ Error obteniendo publicidad:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.setConsent = async (req, res) => {
  try {
    const consent = req.body?.consent;
    if (typeof consent !== 'boolean') {
      return res.status(400).json({ error: 'consent debe ser booleano' });
    }

    await adsService.setAdsConsent(req.user.id, consent);
    res.json({ adsConsent: consent });
  } catch (error) {
    logger.error('❌ Error guardando el consentimiento de publicidad:', error);
    return sendDbErrorOr500(res, error);
  }
};

exports.getConsent = async (req, res) => {
  try {
    const adsConsent = await adsService.hasAdsConsent(req.user.id);
    res.json({ adsConsent });
  } catch (error) {
    logger.error('❌ Error consultando el consentimiento de publicidad:', error);
    return sendDbErrorOr500(res, error);
  }
};
