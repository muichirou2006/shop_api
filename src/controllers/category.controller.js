const asyncHandler = require('../utils/asyncHandler');
const categoryService = require('../services/category.service');

exports.list = asyncHandler(async (req, res) => {
  const data = await categoryService.getCategoryTree();
  res.json({ data });
});

exports.create = asyncHandler(async (req, res) => {
  const data = await categoryService.createCategory(req.valid.body);
  res.status(201).json({ data });
});

exports.rename = asyncHandler(async (req, res) => {
  const data = await categoryService.renameCategory(req.valid.params.id, req.valid.body.name);
  res.json({ data });
});

exports.remove = asyncHandler(async (req, res) => {
  await categoryService.deleteCategory(req.valid.params.id);
  res.status(204).end();
});