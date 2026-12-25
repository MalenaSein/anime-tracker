const express = require('express');
const router = express.Router();
const socialController = require('../controllers/socialController');
const authMiddleware = require('../middleware/authMiddleware');

router.get('/', authMiddleware, socialController.getClubs);
router.post('/', authMiddleware, socialController.createClub);
router.get('/:id/posts', authMiddleware, socialController.getClubPosts);
router.post('/:id/posts', authMiddleware, socialController.createClubPost);
router.delete('/:id/posts/:postId', authMiddleware, socialController.deleteClubPost);
router.get('/:id/messages', authMiddleware, socialController.getClubMessages);
router.post('/:id/messages', authMiddleware, socialController.createClubMessage);
router.delete('/:id/messages/:messageId', authMiddleware, socialController.deleteClubMessage);
router.get('/:id', authMiddleware, socialController.getClub);
router.post('/:id/join', authMiddleware, socialController.joinClub);
router.delete('/:id/leave', authMiddleware, socialController.leaveClub);
router.delete('/:id', authMiddleware, socialController.deleteClub);

module.exports = router;
