const express = require('express');
const router = express.Router();
const { login, biometricLogin, getProfile, changePassword, updateProfilePhoto } = require('../controllers/authController');
const { verifyToken } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimiter');

// Rate-limited login routes
router.post('/login', authLimiter, login);
router.post('/biometric', authLimiter, biometricLogin);

// Authenticated routes
router.get('/profile', verifyToken, getProfile);
router.post('/change-password', verifyToken, changePassword);
router.put('/profile-photo', verifyToken, updateProfilePhoto);

module.exports = router;
