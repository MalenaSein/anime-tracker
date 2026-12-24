const express = require('express');
const router = express.Router();
const socialController = require('../controllers/socialController');
const authMiddleware = require('../middleware/authMiddleware');

router.get('/users', authMiddleware, socialController.searchUsers);
router.get('/friends', authMiddleware, socialController.getFriends);
router.post('/friends/request', authMiddleware, socialController.sendFriendRequest);
router.post('/friends/respond', authMiddleware, socialController.respondFriendRequest);
router.delete('/friends/:friendId', authMiddleware, socialController.removeFriend);

module.exports = router;
