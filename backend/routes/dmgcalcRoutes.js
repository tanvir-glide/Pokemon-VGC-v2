const express = require('express');

const { query } = require('../db');

const router = express.Router();

const statValue = (stats, key) => Number(stats[key]) || 0;

// All pokemon types of one pokemon, as a clean array of names.
async function pokemonTypes(sid) {
  const rows = await query('SELECT type_name, type_name1 FROM pokemon_types WHERE pokemon_sid = ?', [sid]);
  return Array.from(new Set(rows.flatMap((r) => [r.type_name, r.type_name1]).filter(Boolean).map((t) => String(t).trim())));
}

// Effectiveness of a move type against one defending type, from the
// comma-separated strength/weakness lists in the `types` table.
async function typeMultiplier(moveType, defenderTypes) {
  const rows = await query('SELECT strength, weakness FROM types WHERE name = ? LIMIT 1', [moveType]);
  if (rows.length === 0) return 1;
  const strengths = (rows[0].strength || '').split(',').map((s) => s.trim());
  const weaknesses = (rows[0].weakness || '').split(',').map((s) => s.trim());
  return defenderTypes.reduce(
    (mult, dt) => mult * (strengths.includes(dt) ? 2 : 1) * (weaknesses.includes(dt) ? 0.5 : 1),
    1
  );
}

router.post('/api/dmgcalc', async (req, res) => {
  const { attacker, defender, attacker_level = 50, move } = req.body || {};

  for (const [field, value] of [['attacker', attacker], ['defender', defender], ['move', move]]) {
    if (!value || typeof value !== 'string' || !value.trim()) {
      return res.status(400).json({ error: `${field} name is required and must be a non-empty string` });
    }
    if (value.trim().length > 100) {
      return res.status(400).json({ error: 'Input names too long (max 100 chars)' });
    }
  }
  const level = Number(attacker_level);
  if (isNaN(level) || level < 1 || level > 100) {
    return res.status(400).json({ error: 'Attacker level must be a number between 1 and 100' });
  }

  const attackerName = attacker.trim();
  const defenderName = defender.trim();
  const moveName = move.trim();

  // Look up both pokemon, their stats and the move.
  const [attackerRows, defenderRows] = await Promise.all([
    query('SELECT sid FROM pokemon WHERE name = ? LIMIT 1', [attackerName]),
    query('SELECT sid FROM pokemon WHERE name = ? LIMIT 1', [defenderName]),
  ]);
  if (attackerRows.length === 0) return res.status(400).json({ error: `Pokémon "${attackerName}" not found` });
  if (defenderRows.length === 0) return res.status(400).json({ error: `Pokémon "${defenderName}" not found` });
  const attackerSid = attackerRows[0].sid;
  const defenderSid = defenderRows[0].sid;

  const [attackerStats, defenderStats, moveRows, learnRows] = await Promise.all([
    query('SELECT attack, sp_atk FROM bst WHERE pokemon_sid = ? LIMIT 1', [attackerSid]),
    query('SELECT defence, sp_def FROM bst WHERE pokemon_sid = ? LIMIT 1', [defenderSid]),
    query('SELECT code, power, accuracy, type_name, category FROM moves WHERE name = ? LIMIT 1', [moveName]),
    query('SELECT 1 FROM pokemon_moves WHERE pokemon_sid = ? AND move_code = ? LIMIT 1', [attackerSid, moveName]),
  ]);

  const atkStats = attackerStats[0] || {};
  const defStats = defenderStats[0] || {};
  if (!atkStats.attack && !atkStats.sp_atk) return res.status(500).json({ error: 'Attacker stats not found in database' });
  if (!defStats.defence && !defStats.sp_def) return res.status(500).json({ error: 'Defender stats not found in database' });

  if (moveRows.length === 0) return res.status(400).json({ error: `Move "${moveName}" not found` });
  const mv = moveRows[0];
  if (mv.power === null || mv.power === undefined || mv.power === 0) {
    return res.status(400).json({ error: `Move "${moveName}" has no power (status move?)` });
  }
  if (!['Physical', 'Special'].includes(mv.category)) {
    return res.status(500).json({ error: 'Invalid move category in database' });
  }
  if (learnRows.length === 0) {
    return res.status(400).json({ error: `Pokémon "${attackerName}" cannot learn "${moveName}"` });
  }

  const [defenderTypes, attackerTypes] = await Promise.all([
    pokemonTypes(defenderSid),
    pokemonTypes(attackerSid),
  ]);

  const mult = await typeMultiplier(mv.type_name, defenderTypes);
  const stab = attackerTypes.includes(mv.type_name) ? 1.5 : 1.0;

  const attackStat = mv.category === 'Physical' ? statValue(atkStats, 'attack') : statValue(atkStats, 'sp_atk');
  const defenceStat = Math.max(mv.category === 'Physical' ? statValue(defStats, 'defence') : statValue(defStats, 'sp_def'), 1);

  const baseDamage = (((2 * level) / 5 + 2) * (mv.power || 0) * (attackStat / defenceStat)) / 50 + 2;
  const damage = Math.floor(baseDamage * stab * mult);

  return res.json({ damage, details: { base_damage: Math.floor(baseDamage), stab, type_multiplier: mult } });
});

module.exports = router;
