const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const { query } = require('../db');
const { signAccessToken } = require('../auth');

const router = express.Router();

const REFRESH_EXPIRES_DAYS = Number(process.env.JWT_REFRESH_EXPIRES_DAYS || 7);
const REFRESH_LIFETIME_MS = REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000;

// Refresh tokens are random secrets, so only their SHA-256 digest is stored.
const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

async function issueRefreshToken(userId) {
  const token = crypto.randomBytes(48).toString('hex');
  const expiresAt = new Date(Date.now() + REFRESH_LIFETIME_MS);
  await query('INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES (?,?,?)', [userId, hashToken(token), expiresAt]);
  return token;
}

async function rotateRefreshToken(rawToken) {
  const tokenHash = hashToken(rawToken);
  const rows = await query('SELECT user_id, expires_at FROM refresh_tokens WHERE token = ? LIMIT 1', [tokenHash]);
  if (rows.length === 0) return null;
  if (new Date(rows[0].expires_at).getTime() < Date.now()) {
    await query('DELETE FROM refresh_tokens WHERE token = ?', [tokenHash]);
    return null;
  }
  await query('DELETE FROM refresh_tokens WHERE token = ?', [tokenHash]);
  return { userId: rows[0].user_id, newToken: await issueRefreshToken(rows[0].user_id) };
}

const publicUser = (user) => ({ id: user.id, name: user.name, email: user.email, role: user.role });

router.post('/auth/register', async (req, res) => {
  const { name = '', email = '', password = '' } = req.body || {};
  const trimmedEmail = String(email).trim().toLowerCase();
  const trimmedName = String(name).trim();
  const trimmedPass = String(password);

  if (!trimmedName || trimmedName.length > 20) return res.status(400).json({ error: 'Name is required (max 20 chars)' });
  const emailRe = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  if (!emailRe.test(trimmedEmail) || trimmedEmail.length > 200) return res.status(400).json({ error: 'Invalid email' });
  if (trimmedPass.length < 8 || trimmedPass.length > 200) return res.status(400).json({ error: 'Password must be 8-200 characters' });

  const existing = await query('SELECT id FROM users WHERE email = ? LIMIT 1', [trimmedEmail]);
  if (existing.length) return res.status(409).json({ error: 'Email already registered' });

  const hash = await bcrypt.hash(trimmedPass, 10);
  await query('INSERT INTO users (name, email, pass, role) VALUES (?,?,?,?)', [trimmedName, trimmedEmail, hash, 'player']);
  return res.status(201).json({ success: true });
});

router.post('/auth/login', async (req, res) => {
  const { email = '', password = '' } = req.body || {};
  const trimmedEmail = String(email).trim().toLowerCase();
  const trimmedPass = String(password);

  if (!trimmedEmail || !trimmedPass) return res.status(400).json({ error: 'Email and password required' });

  const rows = await query('SELECT id, name, email, pass, role FROM users WHERE email = ? LIMIT 1', [trimmedEmail]);
  const user = rows[0];
  const ok = user && (await bcrypt.compare(trimmedPass, user.pass || ''));
  if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

  return res.json({
    accessToken: signAccessToken(user),
    refreshToken: await issueRefreshToken(user.id),
    user: publicUser(user),
  });
});

router.post('/auth/refresh', async (req, res) => {
  const { refreshToken } = req.body || {};
  if (!refreshToken) return res.status(400).json({ error: 'Refresh token required' });

  const rotated = await rotateRefreshToken(refreshToken);
  if (!rotated) return res.status(401).json({ error: 'Invalid or expired refresh token' });

  const users = await query('SELECT id, name, email, role FROM users WHERE id = ? LIMIT 1', [rotated.userId]);
  if (users.length === 0) return res.status(401).json({ error: 'User not found' });

  return res.json({
    accessToken: signAccessToken(users[0]),
    refreshToken: rotated.newToken,
    user: publicUser(users[0]),
  });
});

router.post('/auth/logout', async (req, res) => {
  const { refreshToken } = req.body || {};
  if (!refreshToken) return res.status(400).json({ error: 'Refresh token required' });
  await query('DELETE FROM refresh_tokens WHERE token = ?', [hashToken(refreshToken)]);
  return res.json({ success: true });
});

module.exports = router;
