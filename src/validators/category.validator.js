const { z } = require('zod');

const createBody = z
  .object({
    name: z.string().trim().min(2).max(100),
    parent_id: z.number().int().positive().nullable().optional(),
  })
  .strict();

const updateBody = z
  .object({
    name: z.string().trim().min(2).max(100),
  })
  .strict();

module.exports = { createBody, updateBody };