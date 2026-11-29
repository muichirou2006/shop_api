const router = require('express').Router();
const controller = require('../controllers/category.controller');
const validate = require('../middleware/validate');
const requireAdmin = require('../middleware/adminAuth');
const { idParams } = require('../validators/product.validator');
const { createBody, updateBody } = require('../validators/category.validator');

router.get('/', controller.list);
router.post('/', requireAdmin, validate({ body: createBody }), controller.create);
router.patch('/:id', requireAdmin, validate({ params: idParams, body: updateBody }), controller.rename);
router.delete('/:id', requireAdmin, validate({ params: idParams }), controller.remove);

module.exports = router;