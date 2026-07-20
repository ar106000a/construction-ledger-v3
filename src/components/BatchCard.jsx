import { useState } from 'react';

// When `viewMonth` (a "YYYY-MM" string) is set, the badge shows the
// batch's status AS OF that month rather than its real current status —
// e.g. a batch delivered in June and closed in July shows Active when
// viewing June, and Sold Out when viewing July (or any later month).
function statusForMonth(batch, viewMonth) {
  if (!viewMonth) return batch.status;
  const closedMonth = batch.closed_at ? batch.closed_at.slice(0, 7) : null;
  if (closedMonth && closedMonth <= viewMonth) return 'sold_out';
  return 'active';
}

export default function BatchCard({ batch, viewMonth, onSell, onDelete }) {
  const {
    batch_no,
    product_name,
    total_cost,
    avg_cost_per_unit,
    quantity_bought,
    quantity_remaining,
    status,
    created_at,
    closed_at,
    has_sales
  } = batch;

  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const displayStatus = statusForMonth(batch, viewMonth);
  const pctRemaining = quantity_bought
    ? Math.round((quantity_remaining / quantity_bought) * 100)
    : 0;

  const money = (n) => `Rs. ${Number(n).toFixed(2)}`;
  const shortDate = (iso) => new Date(iso).toLocaleDateString();

  async function handleDelete() {
    setDeleting(true);
    try {
      await onDelete(batch.id);
    } finally {
      setDeleting(false);
      setConfirming(false);
    }
  }

  return (
    <div className="batch-ticket">
      <div className="ticket-top">
        <div>
          <div className="ticket-item">{product_name}</div>
          <div className="ticket-supplier">Batch #{batch_no}</div>
        </div>
        <span className={`stamp ${displayStatus}`}>
          {displayStatus === 'sold_out' ? 'SOLD OUT' : 'ACTIVE'}
        </span>
      </div>

      <div className="ticket-rows">
        <div className="ticket-row">
          <span>Total cost</span>
          <strong>{money(total_cost)}</strong>
        </div>
        <div className="ticket-row">
          <span>Avg cost / unit</span>
          <strong>{money(avg_cost_per_unit)}</strong>
        </div>
        <div className="ticket-row">
          <span>Bought</span>
          <strong>{quantity_bought} units</strong>
        </div>
        <div className="ticket-row">
          <span>Remaining</span>
          <strong>{quantity_remaining} units</strong>
        </div>
        <div className="ticket-row">
          <span>Delivered</span>
          <strong>{shortDate(created_at)}</strong>
        </div>
        {status === 'sold_out' && closed_at && (
          <div className="ticket-row">
            <span>Closed</span>
            <strong>{shortDate(closed_at)}</strong>
          </div>
        )}
      </div>

      <div className="ticket-bar-track">
        <div className="ticket-bar-fill" style={{ width: `${pctRemaining}%` }} />
      </div>

      {confirming ? (
        <div className="ticket-actions">
          <span className="eyebrow" style={{ flex: 1, alignSelf: 'center' }}>Delete this batch?</span>
          <button className="chip-btn" disabled={deleting} onClick={handleDelete}>
            {deleting ? 'Deleting…' : 'Yes, delete'}
          </button>
          <button
            className="chip-btn"
            style={{ background: 'transparent', color: 'var(--ink-soft)' }}
            onClick={() => setConfirming(false)}
          >
            Cancel
          </button>
        </div>
      ) : (
        <div className="ticket-actions">
          <button
            className="chip-btn"
            disabled={status === 'sold_out'}
            onClick={() => onSell(batch)}
          >
            {status === 'sold_out' ? 'Depleted' : 'Log a Sale'}
          </button>
          {!has_sales && (
            <button
              className="chip-btn"
              style={{ background: 'transparent', color: 'var(--rust)', border: '1.5px solid rgba(178,58,46,0.35)' }}
              onClick={() => setConfirming(true)}
            >
              Delete
            </button>
          )}
        </div>
      )}
    </div>
  );
}