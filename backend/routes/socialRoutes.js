const express = require('express');
const router = express.Router();
const socialController = require('../controllers/socialController');
const authMiddleware = require('../middleware/authMiddleware');

router.get('/users', authMiddleware, socialController.searchUsers);
router.get('/friends', authMiddleware, socialController.getFriends);
router.post('/friends/request', authMiddleware, socialController.sendFriendRequest);
router.post('/friends/respond', authMiddleware, socialController.respondFriendRequest);
router.delete('/friends/:friendId', authMiddleware, socialController.removeFriend);

// Chat privado entre amigos (mensajes directos)
router.get('/messages/threads', authMiddleware, socialController.getDirectThreads);
router.get('/messages/:friendId', authMiddleware, socialController.getDirectMessages);
router.post('/messages/:friendId', authMiddleware, socialController.createDirectMessage);

// Ver en conjunto (watch party)
router.get('/watch-parties', authMiddleware, socialController.getWatchParties);
router.post('/watch-parties', authMiddleware, socialController.createWatchParty);
router.get('/watch-parties/:id', authMiddleware, socialController.getWatchParty);
router.put('/watch-parties/:id', authMiddleware, socialController.updateWatchParty);
router.delete('/watch-parties/:id', authMiddleware, socialController.leaveWatchParty);
router.get('/watch-parties/:id/messages', authMiddleware, socialController.getWatchPartyMessages);
router.post('/watch-parties/:id/messages', authMiddleware, socialController.createWatchPartyMessage);

module.exports = router;
