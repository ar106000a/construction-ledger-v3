import { neon } from '@neondatabase/serverless';

const sql = neon(process.env.DATABASE_URL);

// GET   /api/products -> list all products, alphabetical
// POST  /api/products -> create a new product { name }
// PATCH /api/products -> rename an existing product { id, name }
//
// Products are permanent once created — there is no DELETE here on
// purpose, since batches and sales reference them and deleting one out
// from under existing stock/sales history would orphan records.
export default async function handler(req, res) {
  if (req.method === 'GET') {
    try {
      const products = await sql`
        SELECT id, name, created_at FROM products ORDER BY name ASC
      `;
      return res.status(200).json({ products });
    } catch (error) {
      return res.status(500).json({ error: error.message });
    }
  }

  if (req.method === 'POST') {
    const { name } = req.body || {};
    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Product name is required.' });
    }

    try {
      const [product] = await sql`
        INSERT INTO products (name) VALUES (${name.trim()})
        RETURNING id, name, created_at
      `;
      return res.status(201).json({ product });
    } catch (error) {
      if (error.message?.includes('duplicate key')) {
        return res.status(409).json({ error: `A product named "${name.trim()}" already exists.` });
      }
      return res.status(400).json({ error: error.message });
    }
  }

  if (req.method === 'PATCH') {
    const { id, name } = req.body || {};
    if (!id || !name || !name.trim()) {
      return res.status(400).json({ error: 'id and a new name are required.' });
    }

    try {
      const [product] = await sql`
        UPDATE products SET name = ${name.trim()}
        WHERE id = ${id}
        RETURNING id, name, created_at
      `;
      if (!product) {
        return res.status(404).json({ error: 'Product not found.' });
      }
      return res.status(200).json({ product });
    } catch (error) {
      if (error.message?.includes('duplicate key')) {
        return res.status(409).json({ error: `A product named "${name.trim()}" already exists.` });
      }
      return res.status(400).json({ error: error.message });
    }
  }

  return res.status(405).json({ error: 'Method Not Allowed' });
}
