const express = require('express');
const router = express.Router();
const { login, getProfile, biometricLogin } = require('../controllers/authController');
const { verifyToken } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimiter');

// Rate-limited login route
router.post('/login', authLimiter, login);

// Biometric / Fingerprint login route
router.post('/biometric', biometricLogin);

// Authenticated current profile route
router.get('/profile', verifyToken, getProfile);

module.exports = router;
