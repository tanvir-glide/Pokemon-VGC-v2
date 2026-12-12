// Small helper shared by the team and favorites features: the `player` table
// is a 1:1 extension of `users`, so ensure a row exists before writing to it.
const { query } = require('./db');

async function ensurePlayer(userId) {
  await query('INSERT INTO player (user_id) VALUES (?) ON DUPLICATE KEY UPDATE user_id = user_id', [userId]);
}

module.exports = { ensurePlayer };
