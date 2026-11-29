const router = require('express').Router();

router.use('/products', require('./product.routes'));
router.use('/categories', require('./category.routes'));
router.use('/admin', require('./admin.routes'));

module.exports = router;