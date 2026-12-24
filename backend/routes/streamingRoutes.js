const express = require('express');
const router = express.Router();
const streamingController = require('../controllers/streamingController');
const authMiddleware = require('../middleware/authMiddleware');

router.get('/services', authMiddleware, streamingController.getServices);
router.get('/animes/:id', authMiddleware, streamingController.getStreaming);
router.put('/animes/:id', authMiddleware, streamingController.setStreaming);
router.delete('/animes/:id', authMiddleware, streamingController.deleteStreaming);

module.exports = router;
