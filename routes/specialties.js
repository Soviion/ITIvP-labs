const express = require('express');
const controller = require('../controllers/specialtiesController');
const cacheResponse = require('../middleware/cacheResponse');

const router = express.Router();

router.get('/', cacheResponse('directory'), controller.getAll);
router.get('/:id', cacheResponse('directory'), controller.getById);

module.exports = router;
