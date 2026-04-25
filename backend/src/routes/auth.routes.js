const router = require('express').Router();
const { login, refreshToken, logout, forgotPassword } = require('../controllers/auth.controller');
const { loginValidation } = require('../middleware/validate.middleware');
const { authenticate } = require('../middleware/auth.middleware');

router.post('/login', loginValidation, login);
router.post('/refresh', refreshToken);
router.post('/logout', authenticate, logout);
router.post('/forgot-password', forgotPassword);

module.exports = router;
