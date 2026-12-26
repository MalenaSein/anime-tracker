const express = require('express');
const router = express.Router();
const billingController = require('../controllers/billingController');
const authMiddleware = require('../middleware/authMiddleware');

router.get('/me', authMiddleware, billingController.getMe);
router.get('/plans', authMiddleware, billingController.getPlans);
router.post('/checkout', authMiddleware, billingController.createCheckout);
router.post('/portal', authMiddleware, billingController.createPortal);
router.post('/sync', authMiddleware, billingController.sync);
// Webhook del proveedor por defecto (retrocompatible) y explícito por proveedor.
router.post('/webhook', billingController.webhook);
router.post('/webhook/:provider', billingController.webhook);

module.exports = router;
