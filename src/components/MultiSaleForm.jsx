import { useState } from 'react';
import { api } from '../lib/api.js';

let rowSeq = 0;
const newRow = () => ({ key: rowSeq++, product_id: '', quantity: '', amount: '' });

// Bulk entry for selling several products at once. Each row always sells
// FIFO (oldest active batch first, spilling into the next if needed) —
// there's no per-row batch override here. If you need to force a sale
// out of one specific batch, use the "Log a Sale" button on that batch's
// card in the Stock Yard instead.
//
// One date/time field applies to the WHOLE submission — every row in
// this batch is recorded as happening at that same moment, rather than
// each row picking its own date.
//
// Submission is sequential and NOT atomic across rows: each row is its
// own committed sale on the backend, so if row 3 fails (e.g. not enough
// stock), rows 1 and 2 have already gone through. Results are reported
// per row so nothing is silently lost.
export default function MultiSaleForm({ products, onSold }) {
  const [rows, setRows] = useState([newRow()]);
  const [saleDate, setSaleDate] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [results, setResults] = useState(null);

  function updateRow(key, field, value) {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, [field]: value } : r)));
  }

  function addRow() {
    setRows((rs) => [...rs, newRow()]);
  }

  function removeRow(key) {
    setRows((rs) => (rs.length > 1 ? rs.filter((r) => r.key !== key) : rs));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setResults(null);

    // Same instant applied to every row, resolved once up front.
    const isoDate = saleDate ? new Date(saleDate).toISOString() : undefined;

    const validRows = rows.filter((r) => r.product_id && r.quantity && r.amount);
    const outcomes = [];

    for (const row of validRows) {
      const product = products.find((p) => p.id === row.product_id);
      try {
        await api.recordSale({
          product_id: row.product_id,
          quantity_sold: parseInt(row.quantity, 10),
          total_amount_received: parseFloat(row.amount),
          sale_date: isoDate
        });
        outcomes.push({ key: row.key, product: product?.name, ok: true });
      } catch (err) {
        outcomes.push({ key: row.key, product: product?.name, ok: false, error: err.message });
      }
    }

    setResults(outcomes);
    setSubmitting(false);

    if (outcomes.some((o) => o.ok)) {
      onSold();
    }
    // Clear only the rows that succeeded; leave failed ones for correction.
    const failedKeys = new Set(outcomes.filter((o) => !o.ok).map((o) => o.key));
    setRows((rs) => {
      const remaining = rs.filter((r) => failedKeys.has(r.key) || !validRows.some((v) => v.key === r.key));
      return remaining.length ? remaining : [newRow()];
    });
  }

  if (products.length === 0) {
    return (
      <div className="form-card">
        <span className="eyebrow">No products yet</span>
        <p style={{ marginTop: 6 }}>Add a product in the Products tab before recording a sale.</p>
      </div>
    );
  }

  return (
    <form className="form-card" onSubmit={handleSubmit}>
      <div className="section-head" style={{ marginBottom: 12 }}>
        <span className="section-title" style={{ fontSize: '1rem' }}>Record Sale — Multiple Products</span>
      </div>

      <div className="field" style={{ maxWidth: 260, marginBottom: 18 }}>
        <label className="field-label">Sale date &amp; time (applies to all rows below)</label>
        <input
          type="datetime-local"
          value={saleDate}
          onChange={(e) => setSaleDate(e.target.value)}
        />
        <p className="eyebrow" style={{ marginTop: 6 }}>Leave blank to use right now.</p>
      </div>

      {results && (
        <div style={{ marginBottom: 16 }}>
          {results.map((r) => (
            <div key={r.key} className={r.ok ? 'error-banner' : 'error-banner'} style={r.ok ? {
              background: 'rgba(44,110,73,0.1)', borderLeftColor: '#2c6e49', color: '#2c6e49'
            } : undefined}>
              {r.ok ? `✓ ${r.product} sold successfully.` : `✕ ${r.product || 'Row'}: ${r.error}`}
            </div>
          ))}
        </div>
      )}

      {rows.map((row) => (
        <div key={row.key} className="sale-row">
          <div className="field">
            <label className="field-label">Product</label>
            <select
              required
              value={row.product_id}
              onChange={(e) => updateRow(row.key, 'product_id', e.target.value)}
            >
              <option value="" disabled>Select…</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="field-label">Quantity</label>
            <input
              required
              type="number"
              min="1"
              value={row.quantity}
              onChange={(e) => updateRow(row.key, 'quantity', e.target.value)}
            />
          </div>
          <div className="field">
            <label className="field-label">Total amount (Rs.)</label>
            <input
              required
              type="number"
              step="0.01"
              min="0.01"
              value={row.amount}
              onChange={(e) => updateRow(row.key, 'amount', e.target.value)}
            />
          </div>
          <button
            type="button"
            className="chip-btn remove-row-btn"
            onClick={() => removeRow(row.key)}
            disabled={rows.length === 1}
            title="Remove row"
          >
            ✕
          </button>
        </div>
      ))}

      <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
        <button type="button" className="btn btn-secondary" onClick={addRow}>
          + Add Product
        </button>
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? 'Recording…' : 'Record Sale(s)'}
        </button>
      </div>

      <p className="eyebrow" style={{ marginTop: 14 }}>
        Each row draws from the oldest active batch first, spilling into the next one if needed (FIFO).
        To force a sale from a specific batch, use "Log a Sale" on that batch's card in the Stock Yard instead.
      </p>
    </form>
  );
}