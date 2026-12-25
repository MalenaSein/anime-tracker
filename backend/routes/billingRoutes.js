const express = require('express');
const router = express.Router();
const billingController = require('../controllers/billingController');
const authMiddleware = require('../middleware/authMiddleware');

router.get('/me', authMiddleware, billingController.getMe);
router.get('/plans', authMiddleware, billingController.getPlans);
router.post('/checkout', authMiddleware, billingController.createCheckout);
router.post('/portal', authMiddleware, billingController.createPortal);
router.post('/webhook', billingController.webhook);

module.exports = router;
