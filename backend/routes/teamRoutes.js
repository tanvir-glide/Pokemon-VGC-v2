const express = require('express');

const { pool, query } = require('../db');
const { authMiddleware } = require('../auth');
const { ensurePlayer } = require('../players');

const router = express.Router();

// Single mapping between the JS stat names used by the team builder and the
// DB columns of team_pokemon_evs / team_pokemon_ivs (note: column `spd` is
// special attack and `spe` is speed).
const STAT_KEYS = [
  ['hp', 'hp'],
  ['attack', 'atk'],
  ['defence', 'def'],
  ['sp_atk', 'spa'],
  ['sp_def', 'spd'],
  ['spd', 'spe'],
];

const DEFAULT_EVS = { hp: 0, attack: 0, defence: 0, sp_atk: 0, sp_def: 0, spd: 0 };
const DEFAULT_IVS = { hp: 31, attack: 31, defence: 31, sp_atk: 31, sp_def: 31, spd: 31 };

// JS stat object -> array of column values in STAT_KEYS order.
function statValues(values, fallback) {
  return STAT_KEYS.map(([jsKey]) => {
    const v = Number(values?.[jsKey]);
    return Number.isFinite(v) ? v : fallback[jsKey];
  });
}

// DB stat row -> JS stat object.
function rowToStats(row) {
  const stats = {};
  for (const [jsKey, col] of STAT_KEYS) stats[jsKey] = row?.[col] ?? 0;
  return stats;
}

const placeholder = (n) => `(${Array(n).fill('?').join(',')})`;

// Remove a team's pokemon rows and their children. The child deletes are
// explicit so this is correct whether or not the schema's ON DELETE CASCADE
// FKs exist (the init SQL only runs when the database volume is fresh).
async function deleteTeamPokemon(conn, teamId) {
  const cq = (sql, params) => conn.query(sql, params).then(([r]) => r);
  for (const table of ['team_pokemon_moves', 'team_pokemon_evs', 'team_pokemon_ivs']) {
    await cq(`DELETE FROM ${table} WHERE team_pokemon_id IN (SELECT id FROM team_pokemon WHERE team_id = ?)`, [teamId]);
  }
  await cq('DELETE FROM team_pokemon WHERE team_id = ?', [teamId]);
}

// Save (or overwrite) one of the user's teams. The whole write is a single
// transaction so a failure never leaves a half-saved team behind.
router.post('/team/save', authMiddleware, async (req, res) => {
  const userId = req.user.id;
  const { teamName, teamData, format } = req.body || {};
  if (!teamData || !Array.isArray(teamData)) return res.status(400).json({ error: 'Invalid team data' });

  const desiredName = teamName || 'My Team';
  await ensurePlayer(userId);

  const existing = await query('SELECT id FROM teams WHERE player_id = ? AND team_name = ? LIMIT 1', [userId, desiredName]);
  if (existing.length === 0) {
    const [{ count }] = await query('SELECT COUNT(*) AS count FROM teams WHERE player_id = ?', [userId]);
    if (count >= 5) return res.status(400).json({ error: 'Team limit reached (max 5). Delete a team before saving a new one.' });
  }

  const pokemons = teamData.filter(Boolean);
  const itemNames = [...new Set(pokemons.map((p) => p.item).filter(Boolean))];
  const moveNames = [...new Set(pokemons.flatMap((p) => p.selectedMoves || []).filter(Boolean))];
  const abilityNames = [...new Set(pokemons.map((p) => p.ability).filter(Boolean))];

  // Resolve all name -> id lookups up front, in bulk.
  const itemNos = new Map(
    itemNames.length ? (await query(`SELECT item_no, name FROM items WHERE name IN ${placeholder(itemNames.length)}`, itemNames)).map((r) => [r.name, r.item_no]) : []
  );
  const moveCodes = new Map(
    moveNames.length ? (await query(`SELECT code, name FROM moves WHERE name IN ${placeholder(moveNames.length)}`, moveNames)).map((r) => [r.name, r.code]) : []
  );
  if (abilityNames.length) {
    await query(`INSERT IGNORE INTO ability (name) VALUES ${placeholder(abilityNames.length)}`, abilityNames);
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const cq = (sql, params) => conn.query(sql, params).then(([r]) => r);

    await cq(
      `INSERT INTO teams (player_id, team_name, format, created_at)
       VALUES (?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE team_name = ?, format = ?`,
      [userId, desiredName, format || 'VGC', desiredName, format || 'VGC']
    );
    const teamId = (await cq('SELECT id FROM teams WHERE player_id = ? AND team_name = ? LIMIT 1', [userId, desiredName]))[0].id;

    // Clear the previous pokemon of this team before rewriting it.
    await deleteTeamPokemon(conn, teamId);

    for (let i = 0; i < teamData.length; i++) {
      const p = teamData[i];
      if (!p) continue;

      const tp = await cq(
        `INSERT INTO team_pokemon (team_id, slot, pokemon_sid, item_no, ability_name, nature, level, gender, shiny)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [teamId, i + 1, p.id, itemNos.get(p.item) || null, p.ability || null, p.nature || null, p.level || 50, p.gender || 'N', p.shiny ? 1 : 0]
      );

      const moves = (p.selectedMoves || [])
        .map((name, slot) => (moveCodes.has(name) ? [tp.insertId, moveCodes.get(name), slot + 1] : null))
        .filter(Boolean);
      if (moves.length) await cq('INSERT INTO team_pokemon_moves (team_pokemon_id, move_code, slot) VALUES ?', [moves]);

      await cq(
        `INSERT INTO team_pokemon_evs (team_pokemon_id, ${STAT_KEYS.map(([, c]) => c).join(',')})
         VALUES (?, ${STAT_KEYS.map(() => '?').join(',')})`,
        [tp.insertId, ...statValues(p.evs, DEFAULT_EVS)]
      );
      await cq(
        `INSERT INTO team_pokemon_ivs (team_pokemon_id, ${STAT_KEYS.map(([, c]) => c).join(',')})
         VALUES (?, ${STAT_KEYS.map(() => '?').join(',')})`,
        [tp.insertId, ...statValues(p.ivs, DEFAULT_IVS)]
      );
    }

    await conn.commit();
    res.json({ success: true, teamId });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
});

// Load one of the user's teams. Without a name, the most recent team is
// returned; `?name=` selects a specific one.
router.get('/team/load', authMiddleware, async (req, res) => {
  const userId = req.user.id;
  const teamName = req.query.name;

  const teams = teamName
    ? await query('SELECT id, team_name FROM teams WHERE player_id = ? AND team_name = ? LIMIT 1', [userId, teamName])
    : await query('SELECT id, team_name FROM teams WHERE player_id = ? ORDER BY created_at DESC LIMIT 1', [userId]);
  if (teams.length === 0) return res.json({ team: null });
  const { id: teamId, team_name: name } = teams[0];

  const teamPokemon = await query(
    `SELECT tp.*, p.name AS pokemon_name, i.name AS item_name
     FROM team_pokemon tp
     JOIN pokemon p ON tp.pokemon_sid = p.sid
     LEFT JOIN items i ON tp.item_no = i.item_no
     WHERE tp.team_id = ?
     ORDER BY tp.slot`,
    [teamId]
  );

  const tpIds = teamPokemon.map((tp) => tp.id);
  const sids = [...new Set(teamPokemon.map((tp) => tp.pokemon_sid))];
  const inIds = tpIds.length ? placeholder(tpIds.length) : '(NULL)';
  const inSids = sids.length ? placeholder(sids.length) : '(NULL)';

  // Fetch everything for the whole team in five bulk queries.
  const [moveRows, evRows, ivRows, typeRows, abilityRows, statRows] = await Promise.all([
    query(
      `SELECT tpm.team_pokemon_id, m.name FROM team_pokemon_moves tpm
       JOIN moves m ON tpm.move_code = m.code
       WHERE tpm.team_pokemon_id IN ${inIds} ORDER BY tpm.team_pokemon_id, tpm.slot`,
      tpIds
    ),
    query(`SELECT * FROM team_pokemon_evs WHERE team_pokemon_id IN ${inIds}`, tpIds),
    query(`SELECT * FROM team_pokemon_ivs WHERE team_pokemon_id IN ${inIds}`, tpIds),
    query(`SELECT pokemon_sid, type_name, type_name1 FROM pokemon_types WHERE pokemon_sid IN ${inSids}`, sids),
    query(`SELECT pokemon_sid, ability_name FROM pokemon_abilities WHERE pokemon_sid IN ${inSids}`, sids),
    query(`SELECT * FROM bst WHERE pokemon_sid IN ${inSids}`, sids),
  ]);

  const movesBy = new Map();
  for (const r of moveRows) {
    if (!movesBy.has(r.team_pokemon_id)) movesBy.set(r.team_pokemon_id, []);
    movesBy.get(r.team_pokemon_id).push(r.name);
  }
  const evBy = new Map(evRows.map((r) => [r.team_pokemon_id, r]));
  const ivBy = new Map(ivRows.map((r) => [r.team_pokemon_id, r]));
  const typesBy = new Map();
  for (const r of typeRows) {
    typesBy.set(r.pokemon_sid, [r.type_name, r.type_name1].filter(Boolean).map((t) => String(t).trim()));
  }
  const abilitiesBy = new Map();
  for (const r of abilityRows) {
    if (!abilitiesBy.has(r.pokemon_sid)) abilitiesBy.set(r.pokemon_sid, []);
    abilitiesBy.get(r.pokemon_sid).push(r.ability_name);
  }
  const statsBy = new Map(statRows.map((r) => [r.pokemon_sid, r]));

  const teamData = teamPokemon.map((tp) => ({
    id: tp.pokemon_sid,
    name: tp.pokemon_name,
    types: typesBy.get(tp.pokemon_sid) || [],
    abilities: abilitiesBy.get(tp.pokemon_sid) || [],
    stats: statsBy.get(tp.pokemon_sid) || {},
    level: tp.level,
    ability: tp.ability_name,
    item: tp.item_name,
    nature: tp.nature,
    gender: tp.gender,
    shiny: tp.shiny === 1,
    selectedMoves: movesBy.get(tp.id) || [],
    evs: rowToStats(evBy.get(tp.id)),
    ivs: rowToStats(ivBy.get(tp.id)),
  }));

  while (teamData.length < 6) teamData.push(null);
  res.json({ team: teamData, teamName: name });
});

router.get('/team/list', authMiddleware, async (req, res) => {
  res.json({ teams: await query('SELECT id, team_name, created_at FROM teams WHERE player_id = ? ORDER BY created_at DESC', [req.user.id]) });
});

router.delete('/team/delete', authMiddleware, async (req, res) => {
  const { teamName } = req.body || {};
  if (!teamName || !String(teamName).trim()) return res.status(400).json({ error: 'Team name is required' });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const cq = (sql, params) => conn.query(sql, params).then(([r]) => r);

    const teams = await cq('SELECT id FROM teams WHERE player_id = ? AND team_name = ? LIMIT 1', [req.user.id, teamName]);
    if (teams.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'Team not found' });
    }

    await deleteTeamPokemon(conn, teams[0].id);
    await cq('DELETE FROM teams WHERE id = ?', [teams[0].id]);
    await conn.commit();
    res.json({ success: true });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
});

module.exports = router;
