const express = require('express');
const router = express.Router();
const adsController = require('../controllers/adsController');
const authMiddleware = require('../middleware/authMiddleware');

router.get('/consent', authMiddleware, adsController.getConsent);
router.put('/consent', authMiddleware, adsController.setConsent);
router.get('/:slot', authMiddleware, adsController.getAd);

module.exports = router;
