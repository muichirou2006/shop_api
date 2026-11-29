const router = require('express').Router();
const controller = require('../controllers/admin.controller');
const requireAdmin = require('../middleware/adminAuth');
const upload = require('../middleware/upload');

// Everything under /api/v1/admin needs the admin key.
router.use(requireAdmin);

router.get('/stats', controller.stats);
router.post('/upload', upload, controller.uploadImage);

module.exports = router;