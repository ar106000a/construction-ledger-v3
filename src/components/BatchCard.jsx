export default function BatchCard({ batch, onSell }) {
  const {
    batch_no,
    product_name,
    total_cost,
    avg_cost_per_unit,
    quantity_bought,
    quantity_remaining,
    status
  } = batch;

  const pctRemaining = quantity_bought
    ? Math.round((quantity_remaining / quantity_bought) * 100)
    : 0;

  const money = (n) => `$${Number(n).toFixed(2)}`;

  return (
    <div className="batch-ticket">
      <div className="ticket-top">
        <div>
          <div className="ticket-item">{product_name}</div>
          <div className="ticket-supplier">Batch #{batch_no}</div>
        </div>
        <span className={`stamp ${status}`}>
          {status === 'sold_out' ? 'SOLD OUT' : 'ACTIVE'}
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
      </div>

      <div className="ticket-bar-track">
        <div className="ticket-bar-fill" style={{ width: `${pctRemaining}%` }} />
      </div>

      <div className="ticket-actions">
        <button
          className="chip-btn"
          disabled={status === 'sold_out'}
          onClick={() => onSell(batch)}
        >
          {status === 'sold_out' ? 'Depleted' : 'Log a Sale'}
        </button>
      </div>
    </div>
  );
}
