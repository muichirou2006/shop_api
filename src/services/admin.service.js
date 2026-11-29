const { pool } = require('../config/db');

const LOW_STOCK_LIMIT = 5;

async function getStats() {
  const [[totals]] = await pool.query(
    `SELECT COUNT(*) AS products,
            COALESCE(SUM(status = 'active'), 0) AS active,
            COALESCE(SUM(status = 'out_of_stock'), 0) AS out_of_stock,
            COALESCE(SUM(stock > 0 AND stock <= ?), 0) AS low_stock,
            COALESCE(SUM(stock), 0) AS units,
            COALESCE(SUM(stock * COALESCE(discount_price, price)), 0) AS inventory_value
       FROM products`,
    [LOW_STOCK_LIMIT],
  );
  const [[cats]] = await pool.query('SELECT COUNT(*) AS n FROM categories');

  const [byCategory] = await pool.query(
    `SELECT COALESCE(pc.name, c.name) AS name, COUNT(p.id) AS count
       FROM products p
       JOIN categories c ON c.id = p.category_id
       LEFT JOIN categories pc ON pc.id = c.parent_id
      GROUP BY COALESCE(pc.id, c.id), COALESCE(pc.name, c.name)
      ORDER BY count DESC, name ASC`,
  );

  const [lowStock] = await pool.query(
    `SELECT id, title, stock, status FROM products
      WHERE stock <= ? ORDER BY stock ASC, id ASC LIMIT 8`,
    [LOW_STOCK_LIMIT],
  );

  const [recent] = await pool.query(
    `SELECT id, title, price, discount_price, created_at FROM products
      ORDER BY created_at DESC, id DESC LIMIT 5`,
  );

  return {
    products: Number(totals.products),
    active: Number(totals.active),
    out_of_stock: Number(totals.out_of_stock),
    low_stock: Number(totals.low_stock),
    units_in_stock: Number(totals.units),
    inventory_value: Math.round(Number(totals.inventory_value) * 100) / 100,
    categories: Number(cats.n),
    low_stock_limit: LOW_STOCK_LIMIT,
    by_category: byCategory.map((r) => ({ name: r.name, count: Number(r.count) })),
    low_stock_items: lowStock,
    recent_products: recent,
  };
}

module.exports = { getStats };