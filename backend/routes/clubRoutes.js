const express = require('express');
const router = express.Router();
const socialController = require('../controllers/socialController');
const authMiddleware = require('../middleware/authMiddleware');

router.get('/', authMiddleware, socialController.getClubs);
router.post('/', authMiddleware, socialController.createClub);
router.get('/:id', authMiddleware, socialController.getClub);
router.post('/:id/join', authMiddleware, socialController.joinClub);
router.delete('/:id/leave', authMiddleware, socialController.leaveClub);
router.delete('/:id', authMiddleware, socialController.deleteClub);

module.exports = router;
