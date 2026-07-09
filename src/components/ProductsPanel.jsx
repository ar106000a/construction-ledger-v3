import { useState } from 'react';

export default function ProductsPanel({ products, onCreate, onRename }) {
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editValue, setEditValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function handleCreate(e) {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    setError('');
    try {
      await onCreate(newName.trim());
      setNewName('');
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  }

  function startEdit(product) {
    setEditingId(product.id);
    setEditValue(product.name);
    setError('');
  }

  async function handleRename(id) {
    if (!editValue.trim()) return;
    setSaving(true);
    setError('');
    try {
      await onRename(id, editValue.trim());
      setEditingId(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <form className="form-card" onSubmit={handleCreate}>
        <div className="section-head" style={{ marginBottom: 12 }}>
          <span className="section-title" style={{ fontSize: '1rem' }}>Add Product</span>
        </div>
        <div className="form-grid">
          <div className="field">
            <label className="field-label">Product name</label>
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Cement, Sariya, Sand"
              required
            />
          </div>
        </div>
        <button type="submit" className="btn btn-secondary" disabled={creating}>
          {creating ? 'Adding…' : 'Add to Catalog'}
        </button>
      </form>

      {error && <div className="error-banner">{error}</div>}

      <div className="section-head">
        <span className="section-title">Product Catalog</span>
        <span className="eyebrow">{products.length} product{products.length === 1 ? '' : 's'}</span>
      </div>

      {products.length === 0 ? (
        <div className="empty-state">
          <span className="eyebrow">No products yet</span>
          Add your first product above before logging any stock.
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>Added</th>
                <th style={{ width: 140 }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id}>
                  <td>
                    {editingId === p.id ? (
                      <input
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        autoFocus
                        style={{ fontFamily: 'var(--font-mono)', fontSize: '0.85rem', padding: '6px 8px' }}
                      />
                    ) : (
                      p.name
                    )}
                  </td>
                  <td>{new Date(p.created_at).toLocaleDateString()}</td>
                  <td>
                    {editingId === p.id ? (
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          className="chip-btn"
                          disabled={saving}
                          onClick={() => handleRename(p.id)}
                        >
                          Save
                        </button>
                        <button
                          className="chip-btn"
                          style={{ background: 'transparent', color: 'var(--ink-soft)' }}
                          onClick={() => setEditingId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button className="chip-btn" onClick={() => startEdit(p)}>
                        Rename
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="eyebrow" style={{ marginTop: 14 }}>
        Products can be renamed but not deleted, to keep existing stock and sales history intact.
      </p>
    </div>
  );
}
