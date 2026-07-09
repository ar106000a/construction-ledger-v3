import { useEffect, useState } from 'react';
import { api } from './lib/api.js';
import LoginScreen from './components/LoginScreen.jsx';
import ProductsPanel from './components/ProductsPanel.jsx';
import BatchCard from './components/BatchCard.jsx';
import NewBatchForm from './components/NewBatchForm.jsx';
import SaleModal from './components/SaleModal.jsx';
import MultiSaleForm from './components/MultiSaleForm.jsx';
import AnalyticsTable from './components/AnalyticsTable.jsx';
import SalesLogTable from './components/SalesLogTable.jsx';
import LedgerTable from './components/LedgerTable.jsx';

const SESSION_KEY = 'yard-ledger-authed';

export default function App() {
  const [authed, setAuthed] = useState(() => sessionStorage.getItem(SESSION_KEY) === 'true');
  const [tab, setTab] = useState('stock');
  const [products, setProducts] = useState([]);
  const [batches, setBatches] = useState([]);
  const [analytics, setAnalytics] = useState([]);
  const [loading, setLoading] = useState(false);
  const [creatingBatch, setCreatingBatch] = useState(false);
  const [sellingBatch, setSellingBatch] = useState(null);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    if (authed) refreshAll();
  }, [authed]);

  function showToast(message, type = 'ok') {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3200);
  }

  async function refreshAll() {
    setLoading(true);
    try {
      const [productsRes, stockRes, analyticsRes] = await Promise.all([
        api.getProducts(),
        api.getBatches(),
        api.getAnalytics()
      ]);
      setProducts(productsRes.products || []);
      setBatches(stockRes.batches || []);
      setAnalytics(analyticsRes.rows || []);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  function handleAuthenticated() {
    sessionStorage.setItem(SESSION_KEY, 'true');
    setAuthed(true);
  }

  function handleLogout() {
    sessionStorage.removeItem(SESSION_KEY);
    setAuthed(false);
    setProducts([]);
    setBatches([]);
    setAnalytics([]);
  }

  async function handleCreateProduct(name) {
    await api.createProduct(name);
    showToast('Product added to catalog.');
    await refreshAll();
  }

  async function handleRenameProduct(id, name) {
    await api.renameProduct(id, name);
    showToast('Product renamed.');
    await refreshAll();
  }

  async function handleCreateBatch(payload) {
    setCreatingBatch(true);
    try {
      await api.createBatch(payload);
      showToast('Delivery logged to the yard.');
      await refreshAll();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setCreatingBatch(false);
    }
  }

  // Called from the per-batch SaleModal: always an override sale against
  // that one batch (batchId is always provided here).
  async function handleRecordSale(productId, quantity, totalAmount, batchId) {
    await api.recordSale({
      product_id: productId,
      quantity_sold: quantity,
      total_amount_received: totalAmount,
      batch_id: batchId
    });
    showToast('Sale logged.');
    setSellingBatch(null);
    await refreshAll();
  }

  if (!authed) {
    return <LoginScreen onAuthenticated={handleAuthenticated} />;
  }

  const activeBatches = batches.filter((b) => b.status === 'active');
  const soldOutBatches = batches.filter((b) => b.status === 'sold_out');

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="brand">
          <span className="brand-mark">Yard Ledger</span>
          <span className="brand-sub">BATCH &amp; COSTING TRACKER</span>
        </div>
        <button className="logout-btn" onClick={handleLogout}>Sign out</button>
      </header>

      <div className="container">
        <nav className="tab-row">
          <button className={`tab-btn ${tab === 'stock' ? 'active' : ''}`} onClick={() => setTab('stock')}>
            Stock Yard
          </button>
          <button className={`tab-btn ${tab === 'sell' ? 'active' : ''}`} onClick={() => setTab('sell')}>
            Record Sale
          </button>
          <button className={`tab-btn ${tab === 'sales' ? 'active' : ''}`} onClick={() => setTab('sales')}>
            Sales Log
          </button>
          <button className={`tab-btn ${tab === 'analytics' ? 'active' : ''}`} onClick={() => setTab('analytics')}>
            Margins
          </button>
          <button className={`tab-btn ${tab === 'khata' ? 'active' : ''}`} onClick={() => setTab('khata')}>
            Khaata
          </button>
          <button className={`tab-btn ${tab === 'products' ? 'active' : ''}`} onClick={() => setTab('products')}>
            Products
          </button>
        </nav>

        {tab === 'stock' && (
          <>
            <NewBatchForm products={products} onCreate={handleCreateBatch} submitting={creatingBatch} />

            <div className="section-head">
              <span className="section-title">Active Batches</span>
              <span className="eyebrow">{activeBatches.length} in stock</span>
            </div>

            {loading ? (
              <div className="empty-state"><span className="eyebrow">Loading yard…</span></div>
            ) : activeBatches.length === 0 ? (
              <div className="empty-state">
                <span className="eyebrow">Yard is empty</span>
                Log a delivery above to start tracking stock.
              </div>
            ) : (
              <div className="batch-grid">
                {activeBatches.map((b) => (
                  <BatchCard key={b.id} batch={b} onSell={setSellingBatch} />
                ))}
              </div>
            )}

            {soldOutBatches.length > 0 && (
              <>
                <div className="section-head">
                  <span className="section-title">Sold-Out Batches</span>
                  <span className="eyebrow">{soldOutBatches.length} closed</span>
                </div>
                <div className="batch-grid">
                  {soldOutBatches.map((b) => (
                    <BatchCard key={b.id} batch={b} onSell={setSellingBatch} />
                  ))}
                </div>
              </>
            )}
          </>
        )}

        {tab === 'sell' && <MultiSaleForm products={products} onSold={refreshAll} />}

        {tab === 'sales' && <SalesLogTable batches={batches} products={products} />}

        {tab === 'analytics' && <AnalyticsTable rows={analytics} />}

        {tab === 'khata' && <LedgerTable products={products} />}

        {tab === 'products' && (
          <ProductsPanel products={products} onCreate={handleCreateProduct} onRename={handleRenameProduct} />
        )}
      </div>

      {sellingBatch && (
        <SaleModal
          batch={sellingBatch}
          onClose={() => setSellingBatch(null)}
          onSubmit={handleRecordSale}
        />
      )}

      {toast && <div className={`toast ${toast.type === 'error' ? 'error' : ''}`}>{toast.message}</div>}
    </div>
  );
}
