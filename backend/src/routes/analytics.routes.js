const router = require('express').Router();
const { getAnalytics, getStudentAnalytics } = require('../controllers/analytics.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { requireRole } = require('../middleware/rbac.middleware');

router.get('/', authenticate, requireRole('admin'), getAnalytics);
router.get('/student/:id', authenticate, requireRole('admin'), getStudentAnalytics);

module.exports = router;
