const fs = require('fs');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const adminService = require('../services/admin.service');

exports.stats = asyncHandler(async (req, res) => {
  res.json({ data: await adminService.getStats() });
});

// The browser-supplied file type can be faked, so the first bytes are checked too.
async function looksLikeImage(filePath) {
  const handle = await fs.promises.open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(12);
    await handle.read(buffer, 0, 12, 0);
    const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    const isPng = buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const isWebp = buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP';
    return isJpeg || isPng || isWebp;
  } finally {
    await handle.close();
  }
}

exports.uploadImage = asyncHandler(async (req, res) => {
  if (!req.file) throw new AppError(400, 'No image uploaded (the form field must be named "image")');

  if (!(await looksLikeImage(req.file.path))) {
    await fs.promises.unlink(req.file.path).catch(() => {});
    throw new AppError(400, 'This file is not a valid JPG, PNG or WebP image');
  }

  const imagePath = `/images/${req.file.filename}`;
  res.status(201).json({
    data: { path: imagePath, url: `${req.protocol}://${req.get('host')}${imagePath}` },
  });
});