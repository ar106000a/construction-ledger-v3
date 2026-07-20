import { useState } from 'react';

const empty = { product_id: '', total_cost: '', quantity_bought: '', batch_date: '' };

export default function NewBatchForm({ products, onCreate, submitting }) {
  const [form, setForm] = useState(empty);

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    await onCreate({
      ...form,
      total_cost: parseFloat(form.total_cost),
      quantity_bought: parseInt(form.quantity_bought, 10),
      // date-only input -> UTC midnight is fine here; omit entirely if
      // left blank so the backend falls back to "now".
      batch_date: form.batch_date ? new Date(`${form.batch_date}T00:00:00`).toISOString() : undefined
    });
    setForm(empty);
  }

  const avgUnitCost =
    form.total_cost && form.quantity_bought
      ? (parseFloat(form.total_cost) / parseInt(form.quantity_bought, 10)).toFixed(2)
      : null;

  if (products.length === 0) {
    return (
      <div className="form-card">
        <span className="eyebrow">No products yet</span>
        <p style={{ marginTop: 6 }}>Add a product in the Products tab before logging a delivery.</p>
      </div>
    );
  }

  return (
    <form className="form-card" onSubmit={handleSubmit}>
      <div className="section-head" style={{ marginBottom: 12 }}>
        <span className="section-title" style={{ fontSize: '1rem' }}>New Delivery Intake</span>
      </div>

      <div className="form-grid">
        <div className="field">
          <label className="field-label">Product</label>
          <select
            required
            value={form.product_id}
            onChange={(e) => update('product_id', e.target.value)}
          >
            <option value="" disabled>Select a product…</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label className="field-label">Total batch cost (Rs.)</label>
          <input
            required
            type="number"
            step="0.01"
            min="0.01"
            value={form.total_cost}
            onChange={(e) => update('total_cost', e.target.value)}
            placeholder="e.g. 45000"
          />
        </div>
        <div className="field">
          <label className="field-label">Quantity bought</label>
          <input
            required
            type="number"
            min="1"
            value={form.quantity_bought}
            onChange={(e) => update('quantity_bought', e.target.value)}
          />
        </div>
        <div className="field">
          <label className="field-label">Delivery date</label>
          <input
            type="date"
            value={form.batch_date}
            onChange={(e) => update('batch_date', e.target.value)}
          />
        </div>
      </div>

      <p className="eyebrow" style={{ marginBottom: 14 }}>
        Leave delivery date blank to use today.
      </p>

      {avgUnitCost && (
        <p className="eyebrow" style={{ marginBottom: 14 }}>
          Works out to ${avgUnitCost} / unit on average — selling price is set per sale, not here.
        </p>
      )}

      <button type="submit" className="btn btn-secondary" disabled={submitting}>
        {submitting ? 'Logging…' : 'Log Delivery'}
      </button>
    </form>
  );
}