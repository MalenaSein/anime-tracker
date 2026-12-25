const express = require('express');
const router = express.Router();
const notificationController = require('../controllers/notificationController');
const authMiddleware = require('../middleware/authMiddleware');

router.get('/', authMiddleware, notificationController.list);
router.get('/settings', authMiddleware, notificationController.getSettings);
router.put('/settings', authMiddleware, notificationController.updateSettings);
router.post('/read-all', authMiddleware, notificationController.markAllRead);
router.post('/:id/read', authMiddleware, notificationController.markRead);

module.exports = router;
