import { useState } from 'react';

const overlayStyle = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(27,42,65,0.55)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 20,
  zIndex: 40
};

// Selling directly from a batch card is always an override sale against
// that one batch — if you want FIFO across batches, use the Record Sale
// tab instead, which sells by product without picking a batch.
export default function SaleModal({ batch, onClose, onSubmit }) {
  const [quantity, setQuantity] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [saleDate, setSaleDate] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    const qty = parseInt(quantity, 10);
    const total = parseFloat(totalAmount);

    if (!qty || qty < 1) {
      setError('Enter a quantity of at least 1.');
      return;
    }
    if (qty > batch.quantity_remaining) {
      setError(`Batch #${batch.batch_no} only has ${batch.quantity_remaining} unit(s) remaining.`);
      return;
    }
    if (!total || total <= 0) {
      setError('Enter a total amount received greater than 0.');
      return;
    }

    // datetime-local has no timezone info, so interpret it in the
    // browser's local timezone, then convert to a real ISO instant.
    const isoDate = saleDate ? new Date(saleDate).toISOString() : undefined;

    setSubmitting(true);
    try {
      await onSubmit(batch.product_id, qty, total, batch.id, isoDate);
    } catch (err) {
      setError(err.message || 'Could not record sale.');
    } finally {
      setSubmitting(false);
    }
  }

  const impliedUnitPrice =
    quantity && totalAmount && parseInt(quantity, 10) > 0
      ? (parseFloat(totalAmount) / parseInt(quantity, 10)).toFixed(2)
      : null;

  return (
    <div style={overlayStyle} onClick={onClose}>
      <form
        className="login-card"
        style={{ maxWidth: 340 }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <span className="eyebrow">Sales Slip · Batch #{batch.batch_no}</span>
        <h2 className="login-title" style={{ fontSize: '1.4rem' }}>{batch.product_name}</h2>
        <p className="login-sub">{batch.quantity_remaining} units remaining in this batch</p>

        {error && <div className="error-banner">{error}</div>}

        <label className="field-label">Quantity sold</label>
        <input
          type="number"
          min="1"
          max={batch.quantity_remaining}
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          autoFocus
          required
          style={{ marginBottom: 12 }}
        />

        <label className="field-label">Total amount received (Rs.)</label>
        <input
          type="number"
          step="0.01"
          min="0.01"
          value={totalAmount}
          onChange={(e) => setTotalAmount(e.target.value)}
          placeholder={`avg cost was Rs.${batch.avg_cost_per_unit}`}
          required
          style={{ marginBottom: 12 }}
        />

        <label className="field-label">Sale date &amp; time</label>
        <input
          type="datetime-local"
          value={saleDate}
          onChange={(e) => setSaleDate(e.target.value)}
        />
        <p className="eyebrow" style={{ marginTop: 6 }}>Leave blank to use right now.</p>

        <p style={{ fontFamily: 'var(--font-mono)', fontSize: '0.85rem', marginTop: 10 }}>
          {impliedUnitPrice ? (
            <>Works out to <strong>${impliedUnitPrice}</strong> / unit</>
          ) : (
            'Enter quantity and total to see the price per unit'
          )}
        </p>

        <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
          <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={submitting}>
            {submitting ? 'Saving…' : 'Confirm Sale'}
          </button>
        </div>
      </form>
    </div>
  );
}