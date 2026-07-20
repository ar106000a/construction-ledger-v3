import { neon } from '@neondatabase/serverless';

const sql = neon(process.env.DATABASE_URL);

// GET /api/ledger?product_id=xxx
//
// Returns the "Hisab Kitab Khaata" for one product: every purchase
// (batch) and sale event in chronological order, with two running
// balances:
//
//   - held_after: COST BASIS held in stock. A purchase adds its
//     total_cost, a sale subtracts its cost_of_goods_sold (not the
//     amount the customer paid).
//   - quantity_in_shop (v4): the running UNIT count in stock. A purchase
//     adds quantity_bought, a sale subtracts quantity_sold.
//
// Example: 40 bags land for 40,000 (held -> 40,000, qty -> 40). Sell 20
// of them for 30,000: the sale row shows amount 30,000, held drops to
// 20,000 (half the cost basis), and quantity_in_shop drops to 20 units.
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const { product_id } = req.query || {};
  if (!product_id) {
    return res.status(400).json({ error: 'product_id is required.' });
  }

  try {
    const rows = await sql`
      WITH events AS (
        SELECT
          id,
          created_at AS event_time,
          quantity_bought AS purchase_qty,
          NULL::int AS sale_qty,
          total_cost AS amount,
          total_cost AS cost_delta,
          quantity_bought AS quantity_delta,
          'purchase' AS kind
        FROM inventory_batches
        WHERE product_id = ${product_id}

        UNION ALL

        SELECT
          id,
          created_at,
          NULL::int,
          quantity_sold,
          total_amount_received,
          -cost_of_goods_sold,
          -quantity_sold,
          'sale'
        FROM sales
        WHERE product_id = ${product_id}
      )
      SELECT
        event_time,
        kind,
        purchase_qty,
        sale_qty,
        amount,
        SUM(cost_delta) OVER (
          ORDER BY event_time ASC, id ASC
          ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
        ) AS held_after,
        SUM(quantity_delta) OVER (
          ORDER BY event_time ASC, id ASC
          ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
        ) AS quantity_in_shop
      FROM events
      ORDER BY event_time ASC, id ASC
    `;

    return res.status(200).json({ rows });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
}