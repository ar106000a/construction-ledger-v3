// POST /api/login
// Single-administrator auth: no user table, just a shared secret checked
// server-side. Kept intentionally simple per the PRD's single-deployment scope.

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const { password } = req.body || {};

  if (!process.env.ADMIN_PASSWORD) {
    return res.status(500).json({ error: 'Server is missing ADMIN_PASSWORD configuration.' });
  }

  if (password === process.env.ADMIN_PASSWORD) {
    return res.status(200).json({ authenticated: true });
  }

  return res.status(401).json({ error: 'Invalid credentials.' });
}
