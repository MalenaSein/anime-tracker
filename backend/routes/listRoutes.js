const express = require('express');
const router = express.Router();
const listController = require('../controllers/listController');
const authMiddleware = require('../middleware/authMiddleware');

router.get('/', authMiddleware, listController.getLists);
router.post('/', authMiddleware, listController.createList);
router.get('/:id', authMiddleware, listController.getList);
router.put('/:id', authMiddleware, listController.updateList);
router.delete('/:id', authMiddleware, listController.deleteList);
router.post('/:id/items', authMiddleware, listController.addItem);
router.delete('/:id/items/:animeId', authMiddleware, listController.removeItem);

module.exports = router;
