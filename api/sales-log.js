import { Pool } from '@neondatabase/serverless';

// GET /api/sales-log
//
// Query params (all optional):
//   product_id - filter to one product
//   batch_id   - filter to sales that drew from one specific batch
//                (switches the row shape to that batch's slice of each
//                sale, rather than the sale's full total — see below)
//   from / to  - ISO timestamp bounds (the frontend sends a single
//                calendar day as start-of-day / end-of-day)
//   page       - 1-indexed page number (default 1)
//   limit      - rows per page (default 15, max 200)
//   all        - if "true", ignores page/limit, returns every matching
//                row (used by CSV export, capped at 5000 rows)
//
// Returns: { rows, total, page, limit }
//
// Row shape when no batch_id filter is set (one row per sale):
//   { id, product_id, product_name, quantity_sold, total_amount_received,
//     cost_of_goods_sold, batches_used, created_at }
//
// Row shape when batch_id IS set (one row per allocation — i.e. this
// batch's specific portion of a sale that may have spanned batches):
//   { id, sale_id, product_id, product_name, quantity_sold,
//     total_amount_received, cost_of_goods_sold, batches_used, created_at }
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const { product_id, batch_id, from, to, page = '1', limit = '15', all } = req.query || {};

  const pageNum = Math.max(parseInt(page, 10) || 1, 1);
  const limitNum = Math.min(Math.max(parseInt(limit, 10) || 15, 1), 200);
  const offset = (pageNum - 1) * limitNum;
  const effectiveLimit = all === 'true' ? 5000 : limitNum;
  const effectiveOffset = all === 'true' ? 0 : offset;

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const client = await pool.connect();

  try {
    let total;
    let rows;

    if (batch_id) {
      const conditions = ['a.batch_id = $1'];
      const params = [batch_id];

      if (product_id) {
        params.push(product_id);
        conditions.push(`s.product_id = $${params.length}`);
      }
      if (from) {
        params.push(from);
        conditions.push(`s.created_at >= $${params.length}`);
      }
      if (to) {
        params.push(to);
        conditions.push(`s.created_at <= $${params.length}`);
      }
      const whereClause = `WHERE ${conditions.join(' AND ')}`;

      const countResult = await client.query(
        `SELECT COUNT(*)::int AS count
         FROM sale_batch_allocations a
         JOIN sales s ON s.id = a.sale_id
         ${whereClause}`,
        params
      );
      total = countResult.rows[0].count;

      const dataParams = [...params, effectiveLimit, effectiveOffset];
      const rowsResult = await client.query(
        `SELECT a.id, a.sale_id, s.product_id, p.name AS product_name,
                a.quantity_allocated AS quantity_sold,
                a.amount_allocated AS total_amount_received,
                a.cost_allocated AS cost_of_goods_sold,
                ('Batch #' || b.batch_no) AS batches_used,
                s.created_at
         FROM sale_batch_allocations a
         JOIN sales s ON s.id = a.sale_id
         JOIN products p ON p.id = s.product_id
         JOIN inventory_batches b ON b.id = a.batch_id
         ${whereClause}
         ORDER BY s.created_at DESC
         LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`,
        dataParams
      );
      rows = rowsResult.rows;
    } else {
      const conditions = [];
      const params = [];

      if (product_id) {
        params.push(product_id);
        conditions.push(`s.product_id = $${params.length}`);
      }
      if (from) {
        params.push(from);
        conditions.push(`s.created_at >= $${params.length}`);
      }
      if (to) {
        params.push(to);
        conditions.push(`s.created_at <= $${params.length}`);
      }
      const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

      const countResult = await client.query(
        `SELECT COUNT(*)::int AS count FROM sales s ${whereClause}`,
        params
      );
      total = countResult.rows[0].count;

      const dataParams = [...params, effectiveLimit, effectiveOffset];
      const rowsResult = await client.query(
        `SELECT s.id, s.product_id, p.name AS product_name, s.quantity_sold,
                s.total_amount_received, s.cost_of_goods_sold, s.created_at,
                STRING_AGG(DISTINCT ('Batch #' || b.batch_no), ', ' ORDER BY ('Batch #' || b.batch_no)) AS batches_used
         FROM sales s
         JOIN products p ON p.id = s.product_id
         LEFT JOIN sale_batch_allocations a ON a.sale_id = s.id
         LEFT JOIN inventory_batches b ON b.id = a.batch_id
         ${whereClause}
         GROUP BY s.id, p.name
         ORDER BY s.created_at DESC
         LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`,
        dataParams
      );
      rows = rowsResult.rows;
    }

    return res.status(200).json({ rows, total, page: pageNum, limit: limitNum });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  } finally {
    client.release();
    await pool.end();
  }
}
