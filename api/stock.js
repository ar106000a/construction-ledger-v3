import { neon } from '@neondatabase/serverless';

const sql = neon(process.env.DATABASE_URL);

// GET    /api/stock       -> list all batches (active + sold out), newest first
// POST   /api/stock       -> log a new delivery against an existing product
// DELETE /api/stock?id=.. -> delete a batch, but ONLY if it has zero recorded sales
//
// v4: batches carry has_sales (drives whether Delete is allowed) and
// closed_at (set by /api/sales.js the moment a sale empties the batch).
// POST now accepts an optional batch_date to backdate a delivery,
// falling back to "now" if omitted.
export default async function handler(req, res) {
  if (req.method === 'GET') {
    try {
      const batches = await sql`
        SELECT b.id, b.batch_no, b.product_id, p.name AS product_name,
               b.total_cost, ROUND(b.total_cost / b.quantity_bought, 2) AS avg_cost_per_unit,
               b.quantity_bought, b.quantity_remaining, b.status,
               b.created_at, b.closed_at,
               EXISTS (
                 SELECT 1 FROM sale_batch_allocations a WHERE a.batch_id = b.id
               ) AS has_sales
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
    const { product_id, total_cost, quantity_bought, batch_date } = req.body || {};

    if (!product_id || !total_cost || !quantity_bought) {
      return res.status(400).json({ error: 'product_id, total_cost, and quantity_bought are required.' });
    }
    if (total_cost <= 0 || quantity_bought <= 0) {
      return res.status(400).json({ error: 'Total cost and quantity must be greater than zero.' });
    }

    let createdAt = new Date();
    if (batch_date) {
      createdAt = new Date(batch_date);
      if (isNaN(createdAt.getTime())) {
        return res.status(400).json({ error: 'batch_date is not a valid date.' });
      }
    }

    try {
      const [product] = await sql`SELECT id FROM products WHERE id = ${product_id}`;
      if (!product) {
        return res.status(404).json({ error: 'Selected product does not exist.' });
      }

      const [batch] = await sql`
        INSERT INTO inventory_batches
          (product_id, total_cost, quantity_bought, quantity_remaining, status, created_at)
        VALUES
          (${product_id}, ${total_cost}, ${quantity_bought}, ${quantity_bought}, 'active', ${createdAt.toISOString()})
        RETURNING id, batch_no, product_id, total_cost,
                  ROUND(total_cost / quantity_bought, 2) AS avg_cost_per_unit,
                  quantity_bought, quantity_remaining, status, created_at, closed_at
      `;
      return res.status(201).json({ batch, has_sales: false });
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }
  }

  if (req.method === 'DELETE') {
    const id = req.query?.id || req.body?.id;
    if (!id) {
      return res.status(400).json({ error: 'Batch id is required.' });
    }

    try {
      const [batch] = await sql`SELECT id FROM inventory_batches WHERE id = ${id}`;
      if (!batch) {
        return res.status(404).json({ error: 'Batch not found.' });
      }

      const [allocation] = await sql`
        SELECT 1 FROM sale_batch_allocations WHERE batch_id = ${id} LIMIT 1
      `;
      if (allocation) {
        return res.status(409).json({
          error: 'This batch has recorded sales against it and cannot be deleted.'
        });
      }

      await sql`DELETE FROM inventory_batches WHERE id = ${id}`;
      return res.status(200).json({ success: true });
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }
  }

  return res.status(405).json({ error: 'Method Not Allowed' });
}