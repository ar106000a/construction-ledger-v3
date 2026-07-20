function exportToCSV(rows) {
  const headers = 'Batch,Product,Absolute Cost,Total Revenue,Net Profit\n';
  const body = rows
    .map(
      (r) =>
        `"Batch #${r.batch_no}","${r.product_name}",${r.absolute_cost},${r.total_revenue},${r.net_profit}`
    )
    .join('\n');

  const blob = new Blob([headers + body], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute(
    'download',
    `closed_batch_margins_${new Date().toISOString().split('T')[0]}.csv`
  );
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export default function AnalyticsTable({ rows }) {
  const money = (n) => `Rs. ${Number(n).toFixed(2)}`;

  return (
    <div>
      <div className="section-head">
        <span className="section-title">Closed Batch Margins</span>
        <button
          className="btn btn-secondary"
          disabled={!rows.length}
          onClick={() => exportToCSV(rows)}
        >
          Export CSV
        </button>
      </div>

      <div className="table-wrap">
        {rows.length === 0 ? (
          <div className="empty-state">
            <span className="eyebrow">No sold-out batches yet</span>
            Profit margins appear here once a batch's remaining quantity reaches zero.
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Batch</th>
                <th>Product</th>
                <th>Absolute Cost</th>
                <th>Total Revenue</th>
                <th>Net Profit</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>#{r.batch_no}</td>
                  <td>{r.product_name}</td>
                  <td>{money(r.absolute_cost)}</td>
                  <td>{money(r.total_revenue)}</td>
                  <td className={r.net_profit >= 0 ? 'profit-pos' : 'profit-neg'}>
                    {money(r.net_profit)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
