const express = require('express');
const router = express.Router();
const { login, biometricLogin, getProfile } = require('../controllers/authController');
const { verifyToken } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimiter');

// Rate-limited login routes
router.post('/login', authLimiter, login);
router.post('/biometric', authLimiter, biometricLogin);

// Authenticated current profile route
router.get('/profile', verifyToken, getProfile);

module.exports = router;
