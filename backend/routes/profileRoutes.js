const express = require('express');
const router = express.Router();
const profileController = require('../controllers/profileController');
const authMiddleware = require('../middleware/authMiddleware');

router.get('/me', authMiddleware, profileController.getMyProfile);
router.put('/me', authMiddleware, profileController.updateMyProfile);
router.patch('/language', authMiddleware, profileController.updateMyLanguage);
router.post('/avatar', authMiddleware, profileController.uploadAvatar);
router.delete('/avatar', authMiddleware, profileController.deleteAvatar);
router.post('/banner', authMiddleware, profileController.uploadBanner);
router.delete('/banner', authMiddleware, profileController.deleteBanner);
router.get('/:username', profileController.getPublicProfile);

module.exports = router;
