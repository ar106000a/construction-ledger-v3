import { useState } from 'react';
import { api } from '../lib/api.js';

export default function LoginScreen({ onAuthenticated }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await api.login(password);
      onAuthenticated();
    } catch (err) {
      setError(err.message || 'Invalid credentials');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={handleSubmit}>
        <span className="eyebrow">Yard Ledger</span>
        <h1 className="login-title">Site Sign-In</h1>
        <p className="login-sub">Enter the yard admin password to open the ledger.</p>

        {error && <div className="error-banner">{error}</div>}

        <label className="field-label" htmlFor="password">Admin password</label>
        <input
          id="password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoFocus
          required
        />

        <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
          {loading ? 'Checking…' : 'Unlock Ledger'}
        </button>
      </form>
    </div>
  );
}
