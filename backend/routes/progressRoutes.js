const express = require('express');

const { query } = require('../db');
const { authMiddleware, requireRole } = require('../auth');

const router = express.Router();

// Set end_date for a progress row, defaulting to today. `table` and `keyCol`
// are internal constants, never user input.
async function setProgressEnd(table, keyCol, keyValue, userId, endDate) {
  await query(
    `UPDATE ${table} SET end_date = ${endDate ? '?' : 'CURDATE()'} WHERE user_id = ? AND ${keyCol} = ? AND start_date IS NOT NULL`,
    endDate ? [endDate, userId, keyValue] : [userId, keyValue]
  );
}

router.get('/api/regions', async (req, res) => {
  res.json(await query('SELECT DISTINCT region FROM gyms ORDER BY region'));
});

router.get('/api/gyms', async (req, res) => {
  res.json(await query('SELECT id, gym_name, leader, region, gym_number FROM gyms ORDER BY region, gym_number'));
});

router.get('/api/elite-four', async (req, res) => {
  res.json(await query('SELECT name, region FROM elite_four ORDER BY region, id'));
});

router.get('/api/user-progress', authMiddleware, async (req, res) => {
  res.json(
    await query(
      `SELECT gym_id, start_date, end_date,
              CASE WHEN end_date IS NOT NULL THEN DATEDIFF(end_date, start_date) + 1 ELSE NULL END AS duration_days
       FROM user_gym_progress
       WHERE user_id = ?`,
      [req.user.id]
    )
  );
});

router.get('/api/user-elite-progress', authMiddleware, async (req, res) => {
  res.json(
    await query(
      `SELECT region, start_date, end_date,
              IF(end_date IS NOT NULL, DATEDIFF(end_date, start_date) + 1, NULL) AS duration_days
       FROM user_elite_four_progress
       WHERE user_id = ?`,
      [req.user.id]
    )
  );
});

router.post('/api/start-gym', authMiddleware, async (req, res) => {
  const { gym_id } = req.body || {};
  const userId = req.user.id;

  const gyms = await query('SELECT region, gym_number FROM gyms WHERE id = ?', [gym_id]);
  if (gyms.length === 0) return res.status(404).json({ error: 'Gym not found' });

  const { region, gym_number } = gyms[0];
  if (gym_number > 1) {
    const prev = await query(
      `SELECT end_date FROM user_gym_progress up
       JOIN gyms g ON up.gym_id = g.id
       WHERE g.region = ? AND g.gym_number = ? AND up.user_id = ?`,
      [region, gym_number - 1, userId]
    );
    if (prev.length === 0 || !prev[0].end_date) {
      return res.status(403).json({ error: 'Complete previous gym first' });
    }
  }

  await query(
    `INSERT INTO user_gym_progress (user_id, gym_id, start_date)
     VALUES (?, ?, CURDATE())
     ON DUPLICATE KEY UPDATE start_date = CURDATE()`,
    [userId, gym_id]
  );
  res.json({ success: true });
});

router.post('/api/mark-gym-complete', authMiddleware, async (req, res) => {
  const { gym_id, end_date } = req.body || {};
  if (!gym_id) return res.status(400).json({ error: 'gym_id is required' });
  await setProgressEnd('user_gym_progress', 'gym_id', gym_id, req.user.id, end_date || null);
  res.json({ success: true });
});

router.post('/api/start-elite-four', authMiddleware, async (req, res) => {
  const { region } = req.body || {};
  if (!region) return res.status(400).json({ error: 'Region required' });

  const completed = await query(
    `SELECT COUNT(*) AS cnt FROM user_gym_progress up
     JOIN gyms g ON up.gym_id = g.id
     WHERE up.user_id = ? AND g.region = ? AND up.end_date IS NOT NULL`,
    [req.user.id, region]
  );
  if (completed[0].cnt < 8) return res.status(403).json({ error: 'You must defeat all 8 gyms first!' });

  await query(
    `INSERT INTO user_elite_four_progress (user_id, region, start_date)
     VALUES (?, ?, CURDATE())
     ON DUPLICATE KEY UPDATE start_date = CURDATE()`,
    [req.user.id, region]
  );
  res.json({ success: true });
});

router.post('/api/complete-elite-four', authMiddleware, async (req, res) => {
  const { region, end_date } = req.body || {};
  if (!region) return res.status(400).json({ error: 'region is required' });
  await setProgressEnd('user_elite_four_progress', 'region', region, req.user.id, end_date || null);
  res.json({ success: true });
});

// --- Admin variants: same fix, but for an explicitly named user. ---

router.post('/api/admin/fix-gym-end-date', authMiddleware, requireRole('admin'), async (req, res) => {
  const { gym_id, user_id, end_date } = req.body || {};
  if (!gym_id || !user_id) return res.status(400).json({ error: 'gym_id and user_id are required' });
  await setProgressEnd('user_gym_progress', 'gym_id', gym_id, user_id, end_date || null);
  res.json({ success: true });
});

router.post('/api/admin/fix-elite-end-date', authMiddleware, requireRole('admin'), async (req, res) => {
  const { region, user_id, end_date } = req.body || {};
  if (!region || !user_id) return res.status(400).json({ error: 'region and user_id are required' });
  await setProgressEnd('user_elite_four_progress', 'region', region, user_id, end_date || null);
  res.json({ success: true });
});

module.exports = router;
