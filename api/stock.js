import { neon } from '@neondatabase/serverless';

const sql = neon(process.env.DATABASE_URL);

// GET  /api/stock  -> list all batches (active + sold out), newest first
// POST /api/stock  -> log a new delivery against an existing product
//
// v3: batches no longer carry a free-text item name/supplier — they
// reference a product_id from the catalog, and get a sequential batch_no
// so admins can identify a specific batch when overriding FIFO on a sale.
export default async function handler(req, res) {
  if (req.method === 'GET') {
    try {
      const batches = await sql`
        SELECT b.id, b.batch_no, b.product_id, p.name AS product_name,
               b.total_cost, ROUND(b.total_cost / b.quantity_bought, 2) AS avg_cost_per_unit,
               b.quantity_bought, b.quantity_remaining, b.status, b.created_at
        FROM inventory_batches b
        JOIN products p ON p.id = b.product_id
        ORDER BY b.created_at DESC
      `;
      return res.status(200).json({ batches });
    } catch (error) {
      return res.status(500).json({ error: error.message });
    }
  }

  if (req.method === 'POST') {
    const { product_id, total_cost, quantity_bought } = req.body || {};

    if (!product_id || !total_cost || !quantity_bought) {
      return res.status(400).json({ error: 'product_id, total_cost, and quantity_bought are required.' });
    }
    if (total_cost <= 0 || quantity_bought <= 0) {
      return res.status(400).json({ error: 'Total cost and quantity must be greater than zero.' });
    }

    try {
      const [product] = await sql`SELECT id FROM products WHERE id = ${product_id}`;
      if (!product) {
        return res.status(404).json({ error: 'Selected product does not exist.' });
      }

      const [batch] = await sql`
        INSERT INTO inventory_batches
          (product_id, total_cost, quantity_bought, quantity_remaining, status)
        VALUES
          (${product_id}, ${total_cost}, ${quantity_bought}, ${quantity_bought}, 'active')
        RETURNING id, batch_no, product_id, total_cost,
                  ROUND(total_cost / quantity_bought, 2) AS avg_cost_per_unit,
                  quantity_bought, quantity_remaining, status, created_at
      `;
      return res.status(201).json({ batch });
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }
  }

  return res.status(405).json({ error: 'Method Not Allowed' });
}
