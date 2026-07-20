// Thin wrapper around fetch for the /api serverless functions.
// All requests go to the same origin, since the whole app is one deployment.

async function request(path, options = {}) {
  const res = await fetch(`/api/${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data.error || `Request to /api/${path} failed`);
  }

  return data;
}

function buildQuery(params = {}) {
  const usable = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '');
  if (!usable.length) return '';
  const qs = new URLSearchParams(usable.map(([k, v]) => [k, String(v)]));
  return `?${qs.toString()}`;
}

export const api = {
  login: (password) =>
    request('login', { method: 'POST', body: JSON.stringify({ password }) }),

  // ---- Products catalog ----
  getProducts: () => request('products', { method: 'GET' }),
  createProduct: (name) => request('products', { method: 'POST', body: JSON.stringify({ name }) }),
  renameProduct: (id, name) =>
    request('products', { method: 'PATCH', body: JSON.stringify({ id, name }) }),

  // ---- Stock / batches ----
  getBatches: () => request('stock', { method: 'GET' }),

  // batch = { product_id, total_cost, quantity_bought, batch_date? }
  // batch_date omitted -> defaults to now, server-side.
  createBatch: (batch) =>
    request('stock', { method: 'POST', body: JSON.stringify(batch) }),

  // Only succeeds if the batch has zero recorded sales (enforced server-side).
  deleteBatch: (id) => request(`stock?id=${id}`, { method: 'DELETE' }),

  // sale = { product_id, quantity_sold, total_amount_received, batch_id?, sale_date? }
  // batch_id omitted -> FIFO across active batches for that product.
  // sale_date omitted -> defaults to now, server-side.
  recordSale: (sale) =>
    request('sales', { method: 'POST', body: JSON.stringify(sale) }),

  getAnalytics: () => request('sales', { method: 'GET' }),

  // filters = { product_id, batch_id, from, to, page, limit }
  getSalesLog: (filters = {}) =>
    request(`sales-log${buildQuery(filters)}`, { method: 'GET' }),

  // fetches every matching row (ignores pagination) for CSV export
  getSalesLogAll: (filters = {}) =>
    request(`sales-log${buildQuery({ ...filters, all: 'true' })}`, { method: 'GET' }),

  // ---- Hisab Kitab Khaata ----
  getLedger: (productId) => request(`ledger${buildQuery({ product_id: productId })}`, { method: 'GET' })
};