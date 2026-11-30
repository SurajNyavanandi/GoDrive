const express = require('express');
const router = express.Router();
const { register, login, refreshToken, logout, getMe } = require('../controllers/authController');
const { protect } = require('../middlewares/authMiddleware');
const { validate } = require('../middlewares/validateMiddleware');
const { authRegisterSchema, authLoginSchema, authRefreshSchema } = require('../validators');
const { authLimiter } = require('../middlewares/rateLimiter');

router.post('/register', authLimiter, validate(authRegisterSchema, 'body'), register);
router.post('/login', authLimiter, validate(authLoginSchema, 'body'), login);
router.post('/refresh', authLimiter, validate(authRefreshSchema, 'body'), refreshToken);
router.post('/logout', logout);
router.get('/me', protect, getMe);

module.exports = router;
