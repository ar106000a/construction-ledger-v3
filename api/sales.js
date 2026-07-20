import { neon, Pool } from '@neondatabase/serverless';

const sql = neon(process.env.DATABASE_URL);

// GET  /api/sales -> per-batch profit margin analytics for closed (sold_out) batches
// POST /api/sales -> record a sale against a PRODUCT (not a batch)
//
// Sales are entered at the product level: { product_id, quantity_sold,
// total_amount_received, batch_id?, sale_date? }.
//
//   - Default (no batch_id): consume active batches for this product
//     oldest-first (FIFO by created_at). If the oldest batch doesn't
//     have enough, spill into the next-oldest, and so on. The entered
//     total_amount_received is split across whichever batches got
//     touched, proportional to quantity.
//   - Override (batch_id given): the entire sale must come from that one
//     batch. If it doesn't have enough quantity_remaining, the sale is
//     rejected outright (no spillover) with a clear error.
//   - sale_date (v4, optional): backdates/overrides when the sale is
//     recorded, falling back to "now" if omitted. This timestamp is used
//     both for the sale's own created_at AND, if this sale is the one
//     that brings a batch's quantity_remaining to zero, for that batch's
//     closed_at — so the Stock Yard's "Closed: ..." date reflects the
//     sale's effective date, not whenever the request happened to run.
//
// Either way, sale_batch_allocations records exactly which batch(es) the
// sale drew from and how much cost/revenue is attributed to each, which
// is what keeps per-batch profit (below) accurate even though the admin
// never picks a batch on the normal/FIFO path.
export default async function handler(req, res) {
  if (req.method === 'GET') {
    try {
      const rows = await sql`
        SELECT
          b.id,
          b.batch_no,
          p.name AS product_name,
          b.total_cost AS absolute_cost,
          COALESCE(SUM(a.amount_allocated), 0) AS total_revenue,
          (COALESCE(SUM(a.amount_allocated), 0) - b.total_cost) AS net_profit
        FROM inventory_batches b
        JOIN products p ON p.id = b.product_id
        LEFT JOIN sale_batch_allocations a ON a.batch_id = b.id
        WHERE b.status = 'sold_out'
        GROUP BY b.id, p.name
        ORDER BY b.created_at DESC
      `;
      return res.status(200).json({ rows });
    } catch (error) {
      return res.status(500).json({ error: error.message });
    }
  }

  if (req.method === 'POST') {
    const { product_id, quantity_sold, total_amount_received, batch_id, sale_date } = req.body || {};

    if (!product_id || !quantity_sold || quantity_sold <= 0) {
      return res.status(400).json({ error: 'product_id and a positive quantity_sold are required.' });
    }
    if (!total_amount_received || total_amount_received <= 0) {
      return res.status(400).json({ error: 'A positive total_amount_received is required.' });
    }

    let saleTimestamp = new Date();
    if (sale_date) {
      saleTimestamp = new Date(sale_date);
      if (isNaN(saleTimestamp.getTime())) {
        return res.status(400).json({ error: 'sale_date is not a valid date.' });
      }
    }
    const saleTimestampIso = saleTimestamp.toISOString();

    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      let candidateBatches;

      if (batch_id) {
        // Override path: this one batch only, hard-stop if it's short.
        const { rows } = await client.query(
          `SELECT id, batch_no, total_cost, quantity_bought, quantity_remaining
           FROM inventory_batches
           WHERE id = $1 AND product_id = $2
           FOR UPDATE`,
          [batch_id, product_id]
        );
        const batch = rows[0];
        if (!batch) {
          throw new Error('Selected batch does not exist for this product.');
        }
        if (batch.quantity_remaining < quantity_sold) {
          throw new Error(
            `Batch #${batch.batch_no} only has ${batch.quantity_remaining} unit(s) remaining — ` +
              `reduce the quantity or remove the batch override to draw from other batches (FIFO).`
          );
        }
        candidateBatches = [batch];
      } else {
        // FIFO path: oldest active batches for this product first.
        const { rows } = await client.query(
          `SELECT id, batch_no, total_cost, quantity_bought, quantity_remaining
           FROM inventory_batches
           WHERE product_id = $1 AND status = 'active' AND quantity_remaining > 0
           ORDER BY created_at ASC
           FOR UPDATE`,
          [product_id]
        );
        candidateBatches = rows;

        const totalAvailable = candidateBatches.reduce((sum, b) => sum + b.quantity_remaining, 0);
        if (totalAvailable < quantity_sold) {
          throw new Error(
            `Insufficient total stock for this product — only ${totalAvailable} unit(s) remain across all active batches.`
          );
        }
      }

      const allocations = buildAllocations(candidateBatches, quantity_sold, total_amount_received);
      const costOfGoodsSold = allocations.reduce((sum, a) => sum + a.cost, 0);

      const { rows: saleRows } = await client.query(
        `INSERT INTO sales (product_id, quantity_sold, total_amount_received, cost_of_goods_sold, created_at)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, product_id, quantity_sold, total_amount_received, cost_of_goods_sold, created_at`,
        [product_id, quantity_sold, total_amount_received, costOfGoodsSold, saleTimestampIso]
      );
      const sale = saleRows[0];

      for (const alloc of allocations) {
        const newRemaining = alloc.batch.quantity_remaining - alloc.quantity;
        const newStatus = newRemaining === 0 ? 'sold_out' : 'active';

        await client.query(
          `UPDATE inventory_batches
           SET quantity_remaining = $1,
               status = $2,
               closed_at = CASE WHEN $5 = 'sold_out' THEN $4::timestamptz ELSE closed_at END
           WHERE id = $3`,
          [newRemaining, newStatus, alloc.batch.id, saleTimestampIso, newStatus]
        );

        await client.query(
          `INSERT INTO sale_batch_allocations
             (sale_id, batch_id, quantity_allocated, cost_allocated, amount_allocated)
           VALUES ($1, $2, $3, $4, $5)`,
          [sale.id, alloc.batch.id, alloc.quantity, alloc.cost, alloc.amount]
        );
      }

      await client.query('COMMIT');

      return res.status(200).json({
        success: true,
        sale,
        batches_used: allocations.map((a) => a.batch.batch_no)
      });
    } catch (error) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: error.message });
    } finally {
      client.release();
      await pool.end();
    }
  }

  return res.status(405).json({ error: 'Method Not Allowed' });
}

// Walks `batches` in the order given (already oldest-first for FIFO, or a
// single batch for an override) and greedily fills `quantityNeeded`,
// splitting `totalAmount` proportionally by quantity across whichever
// batches get touched. The final batch touched absorbs any rounding
// remainder so the allocations always sum exactly to totalAmount.
function buildAllocations(batches, quantityNeeded, totalAmount) {
  let remainingQty = quantityNeeded;
  let remainingAmount = totalAmount;
  const allocations = [];

  for (const batch of batches) {
    if (remainingQty <= 0) break;

    const qtyFromBatch = Math.min(remainingQty, batch.quantity_remaining);
    if (qtyFromBatch <= 0) continue;

    const avgCostPerUnit = batch.total_cost / batch.quantity_bought;
    const costFromBatch = round2(avgCostPerUnit * qtyFromBatch);

    const isFinalAllocation = qtyFromBatch === remainingQty;
    const amountFromBatch = isFinalAllocation
      ? round2(remainingAmount)
      : round2(totalAmount * (qtyFromBatch / quantityNeeded));

    allocations.push({ batch, quantity: qtyFromBatch, cost: costFromBatch, amount: amountFromBatch });

    remainingQty -= qtyFromBatch;
    remainingAmount -= amountFromBatch;
  }

  return allocations;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}