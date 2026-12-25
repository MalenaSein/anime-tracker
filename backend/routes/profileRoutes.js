const express = require('express');
const router = express.Router();
const profileController = require('../controllers/profileController');
const authMiddleware = require('../middleware/authMiddleware');

router.get('/me', authMiddleware, profileController.getMyProfile);
router.put('/me', authMiddleware, profileController.updateMyProfile);
router.post('/avatar', authMiddleware, profileController.uploadAvatar);
router.get('/:username', profileController.getPublicProfile);

module.exports = router;
