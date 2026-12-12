const express = require('express');

const { query } = require('../db');
const { authMiddleware } = require('../auth');
const { ensurePlayer } = require('../players');

const router = express.Router();

router.get('/api/favorite', authMiddleware, async (req, res) => {
  const rows = await query(
    `SELECT p.sid AS id, p.name FROM player pl
     JOIN pokemon p ON pl.pokemon_sid = p.sid
     WHERE pl.user_id = ? LIMIT 1`,
    [req.user.id]
  );
  res.json({ favoritePokemon: rows[0] || null });
});

router.post('/api/favorite', authMiddleware, async (req, res) => {
  const { pokemonId } = req.body || {};
  if (!pokemonId) return res.status(400).json({ error: 'Pokemon ID is required' });

  const found = await query('SELECT sid FROM pokemon WHERE sid = ? LIMIT 1', [pokemonId]);
  if (found.length === 0) return res.status(400).json({ error: 'Invalid Pokemon ID' });

  await ensurePlayer(req.user.id);
  await query('UPDATE player SET pokemon_sid = ? WHERE user_id = ?', [pokemonId, req.user.id]);
  res.json({ success: true, pokemonId });
});

router.delete('/api/favorite', authMiddleware, async (req, res) => {
  await query('UPDATE player SET pokemon_sid = NULL WHERE user_id = ?', [req.user.id]);
  res.json({ success: true });
});

module.exports = router;
