const { pool } = require('../config/db');
const AppError = require('../utils/AppError');
const { slugify } = require('../utils/helpers');

/**
 * Parent categories, each with `children`. `product_count` of a parent includes
 * the products of its subcategories.
 */
async function getCategoryTree() {
  const [rows] = await pool.query(
    `SELECT c.id, c.parent_id, c.name, c.slug, COUNT(p.id) AS product_count
       FROM categories c
       LEFT JOIN products p ON p.category_id = c.id
      GROUP BY c.id, c.parent_id, c.name, c.slug
      ORDER BY c.name ASC`,
  );

  const nodes = new Map(
    rows.map((r) => [
      r.id,
      { id: r.id, name: r.name, slug: r.slug, product_count: Number(r.product_count), children: [] },
    ]),
  );
  const roots = [];

  for (const row of rows) {
    const node = nodes.get(row.id);
    const parent = row.parent_id ? nodes.get(row.parent_id) : null;
    if (parent) {
      parent.children.push(node);
      parent.product_count += node.product_count;
    } else {
      roots.push(node);
    }
  }
  return roots;
}

async function categoryExists(id) {
  const [rows] = await pool.query('SELECT id FROM categories WHERE id = ? LIMIT 1', [id]);
  return rows.length > 0;
}

async function createCategory({ name, parent_id: parentId }) {
  if (parentId) {
    const [parents] = await pool.query('SELECT id, parent_id FROM categories WHERE id = ? LIMIT 1', [parentId]);
    if (parents.length === 0) {
      throw new AppError(400, 'Validation failed', [
        { in: 'body', field: 'parent_id', message: 'Parent category does not exist' },
      ]);
    }
    if (parents[0].parent_id !== null) {
      throw new AppError(400, 'Validation failed', [
        { in: 'body', field: 'parent_id', message: 'Categories can only be two levels deep' },
      ]);
    }
  }

  const slug = slugify(name);
  if (!slug) throw new AppError(400, 'Category name must contain letters or numbers');

  try {
    const [result] = await pool.query(
      'INSERT INTO categories (parent_id, name, slug) VALUES (?, ?, ?)',
      [parentId || null, name, slug],
    );
    return { id: result.insertId, name, slug, parent_id: parentId || null };
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') throw new AppError(409, 'A category with this name already exists');
    throw err;
  }
}

// The slug is kept on purpose, so links and app filters keep working after a rename.
async function renameCategory(id, name) {
  const [result] = await pool.query('UPDATE categories SET name = ? WHERE id = ?', [name, id]);
  if (result.affectedRows === 0) throw new AppError(404, 'Category not found');
  const [[row]] = await pool.query('SELECT id, parent_id, name, slug FROM categories WHERE id = ?', [id]);
  return row;
}

async function deleteCategory(id) {
  if (!(await categoryExists(id))) throw new AppError(404, 'Category not found');

  const [[children]] = await pool.query('SELECT COUNT(*) AS n FROM categories WHERE parent_id = ?', [id]);
  if (Number(children.n) > 0) {
    throw new AppError(409, 'Delete or move its subcategories first');
  }
  const [[products]] = await pool.query('SELECT COUNT(*) AS n FROM products WHERE category_id = ?', [id]);
  if (Number(products.n) > 0) {
    throw new AppError(409, `This category still has ${products.n} product(s). Move or delete them first`);
  }
  await pool.query('DELETE FROM categories WHERE id = ?', [id]);
}

module.exports = {
  getCategoryTree,
  categoryExists,
  createCategory,
  renameCategory,
  deleteCategory,
};