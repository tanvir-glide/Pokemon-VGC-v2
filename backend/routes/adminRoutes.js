const express = require('express');

const { query } = require('../db');
const { authMiddleware, requireRole } = require('../auth');

const router = express.Router();

router.get('/api/admin/users', authMiddleware, requireRole('admin'), async (req, res) => {
  res.json(await query('SELECT id, name, email, role FROM users ORDER BY id ASC LIMIT 500'));
});

router.post('/api/admin/set-role', authMiddleware, requireRole('admin'), async (req, res) => {
  const { user_id, role } = req.body || {};
  if (!user_id || !['admin', 'player'].includes(role)) return res.status(400).json({ error: 'Invalid input' });

  await query('UPDATE users SET role = ? WHERE id = ?', [role, user_id]);

  // Keep the admin table in sync with the users.role flag.
  if (role === 'admin') {
    await query('INSERT IGNORE INTO admin (user_id) VALUES (?)', [user_id]);
  } else {
    await query('DELETE FROM admin WHERE user_id = ?', [user_id]);
  }
  res.json({ success: true });
});

module.exports = router;
