import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';

export default function LedgerTable({ products }) {
  const [productId, setProductId] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!productId) {
      setRows([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError('');

    api
      .getLedger(productId)
      .then((data) => !cancelled && setRows(data.rows || []))
      .catch((err) => !cancelled && setError(err.message))
      .finally(() => !cancelled && setLoading(false));

    return () => {
      cancelled = true;
    };
  }, [productId]);

  const money = (n) => `Rs.${Number(n).toFixed(2)}`;

  return (
    <div>
      <div className="section-head">
        <span className="section-title">Hisab Kitab Khaata</span>
      </div>

      <div className="filter-bar">
        <div className="field">
          <label className="field-label">Product</label>
          <select value={productId} onChange={(e) => setProductId(e.target.value)}>
            <option value="">Select a product…</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}

      <div className="table-wrap">
        {!productId ? (
          <div className="empty-state">
            <span className="eyebrow">No product selected</span>
            Pick a product above to see its running purchase/sale ledger.
          </div>
        ) : loading ? (
          <div className="empty-state">
            <span className="eyebrow">Loading khaata…</span>
          </div>
        ) : rows.length === 0 ? (
          <div className="empty-state">
            <span className="eyebrow">No entries yet</span>
            Log a delivery or a sale for this product to start its ledger.
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Purchase</th>
                <th>Sale</th>
                <th>Amount</th>
                <th>Qty in Shop</th>
                <th>Held in Stock (Rs.)</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td>{new Date(r.event_time).toLocaleDateString()}</td>
                  <td>{r.purchase_qty ?? '—'}</td>
                  <td>{r.sale_qty ?? '—'}</td>
                  <td>{money(r.amount)}</td>
                  <td>{r.quantity_in_shop}</td>
                  <td>{money(r.held_after)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <p className="eyebrow" style={{ marginTop: 14 }}>
        "Qty in Shop" is a running unit count. "Held in Stock (Rs.)" tracks cost basis, not sale price
        — a purchase adds its total cost, a sale subtracts only the cost of the units that left,
        regardless of what they sold for.
      </p>
    </div>
  );
}