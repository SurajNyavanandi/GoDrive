const express = require('express');
const router = express.Router();
const { getFileHandler } = require('../controllers/fileController');

router.get('/:id', getFileHandler);

module.exports = router;
