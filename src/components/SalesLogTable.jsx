import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';

function exportSalesToCSV(rows) {
  const headers = 'Date,Product,Batches Used,Quantity Sold,Total Received,Cost of Goods Sold\n';
  const body = rows
    .map((r) => {
      const date = new Date(r.created_at).toISOString();
      return `"${date}","${r.product_name}","${r.batches_used || ''}",${r.quantity_sold},${r.total_amount_received},${r.cost_of_goods_sold}`;
    })
    .join('\n');

  const blob = new Blob([headers + body], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `sales_log_${new Date().toISOString().split('T')[0]}.csv`);
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function dayBounds(dateStr) {
  if (!dateStr) return { from: undefined, to: undefined };
  const from = new Date(`${dateStr}T00:00:00`).toISOString();
  const to = new Date(`${dateStr}T23:59:59.999`).toISOString();
  return { from, to };
}

const PAGE_SIZE = 15;

export default function SalesLogTable({ batches, products }) {
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [productId, setProductId] = useState('');
  const [batchId, setBatchId] = useState('');
  const [date, setDate] = useState('');
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  const batchOptions = productId ? batches.filter((b) => b.product_id === productId) : [];
  const { from, to } = dayBounds(date);
  const filters = { product_id: productId || undefined, batch_id: batchId || undefined, from, to };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');

    api
      .getSalesLog({ ...filters, page, limit: PAGE_SIZE })
      .then((data) => {
        if (cancelled) return;
        setRows(data.rows || []);
        setTotal(data.total || 0);
      })
      .catch((err) => !cancelled && setError(err.message))
      .finally(() => !cancelled && setLoading(false));

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId, batchId, date, page]);

  function handleProductChange(value) {
    setProductId(value);
    setBatchId(''); // batch options are scoped to the product, so reset
    setPage(1);
  }

  function resetToFirstPage(setter) {
    return (value) => {
      setter(value);
      setPage(1);
    };
  }

  async function handleExport() {
    setExporting(true);
    try {
      const data = await api.getSalesLogAll(filters);
      exportSalesToCSV(data.rows);
    } catch (err) {
      setError(err.message);
    } finally {
      setExporting(false);
    }
  }

  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);
  const money = (n) => `Rs.${Number(n).toFixed(2)}`;

  return (
    <div>
      <div className="section-head">
        <span className="section-title">Sales Log</span>
        <button className="btn btn-secondary" disabled={!rows.length || exporting} onClick={handleExport}>
          {exporting ? 'Preparing…' : 'Export CSV'}
        </button>
      </div>

      <div className="filter-bar">
        <div className="field">
          <label className="field-label">Date</label>
          <input type="date" value={date} onChange={(e) => resetToFirstPage(setDate)(e.target.value)} />
        </div>
        <div className="field">
          <label className="field-label">Product</label>
          <select value={productId} onChange={(e) => handleProductChange(e.target.value)}>
            <option value="">All products</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label className="field-label">Batch</label>
          <select
            value={batchId}
            onChange={(e) => resetToFirstPage(setBatchId)(e.target.value)}
            disabled={!productId}
          >
            <option value="">{productId ? 'All batches' : 'Select a product first'}</option>
            {batchOptions.map((b) => (
              <option key={b.id} value={b.id}>Batch #{b.batch_no}</option>
            ))}
          </select>
        </div>
        {(productId || batchId || date) && (
          <button
            type="button"
            className="btn btn-secondary"
            style={{ alignSelf: 'flex-end' }}
            onClick={() => {
              setProductId('');
              setBatchId('');
              setDate('');
              setPage(1);
            }}
          >
            Clear filters
          </button>
        )}
      </div>

      {error && <div className="error-banner">{error}</div>}

      <div className="table-wrap">
        {loading ? (
          <div className="empty-state">
            <span className="eyebrow">Loading sales…</span>
          </div>
        ) : rows.length === 0 ? (
          <div className="empty-state">
            <span className="eyebrow">No sales match these filters</span>
            Try a different date or clearing the product/batch filter.
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Product</th>
                <th>Batches</th>
                <th>Qty Sold</th>
                <th>Total Received</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{new Date(r.created_at).toLocaleString()}</td>
                  <td>{r.product_name}</td>
                  <td>{r.batches_used || '—'}</td>
                  <td>{r.quantity_sold}</td>
                  <td>{money(r.total_amount_received)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {total > 0 && (
        <div className="pagination-bar">
          <span className="eyebrow">
            {total} sale{total === 1 ? '' : 's'} · page {page} of {totalPages}
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              className="btn btn-secondary"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(p - 1, 1))}
            >
              ← Prev
            </button>
            <button
              className="btn btn-secondary"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(p + 1, totalPages))}
            >
              Next →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
