const express = require('express');

const { query } = require('../db');

const router = express.Router();

// Deduplicate the joined type rows of a pokemon list query into one entry
// per pokemon with a clean `types` array.
function groupTypes(rows) {
  const map = new Map();
  for (const r of rows) {
    if (!map.has(r.id)) map.set(r.id, { id: r.id, name: r.name, types: new Set() });
    const entry = map.get(r.id);
    for (const t of [r.type_name, r.type_name1]) {
      if (t) entry.types.add(String(t).trim());
    }
  }
  for (const entry of map.values()) {
    entry.types = Array.from(entry.types).filter(Boolean);
  }
  return Array.from(map.values());
}

router.get('/pokemon/search', async (req, res) => {
  const name = String(req.query.name || '').trim();
  if (name.length > 50) return res.status(400).json({ error: 'Search too long (max 50 chars)' });

  const rows = await query(
    `
    SELECT p.sid AS id, p.name, pt.type_name, pt.type_name1, pa.ability_name
    FROM pokemon p
    LEFT JOIN pokemon_types pt ON p.sid = pt.pokemon_sid
    LEFT JOIN pokemon_abilities pa ON p.sid = pa.pokemon_sid
    WHERE p.name LIKE ?
    LIMIT 100
    `,
    [`%${name}%`]
  );

  const abilities = new Map();
  for (const r of rows) {
    if (r.ability_name && !abilities.has(r.id)) abilities.set(r.id, r.ability_name);
  }

  res.json(groupTypes(rows).map((e) => ({ ...e, ability_name: abilities.get(e.id) || null })));
});

router.get('/pokemon', async (req, res) => {
  const { search = '', type = '' } = req.query;
  const searchTerm = String(search || '').trim();
  if (searchTerm.length > 50) return res.status(400).json({ error: 'Search too long (max 50 chars)' });

  const sql = `
    SELECT p.sid AS id, p.name, pt.type_name, pt.type_name1
    FROM pokemon p
    LEFT JOIN pokemon_types pt ON p.sid = pt.pokemon_sid
    WHERE p.name LIKE ?
    ${type ? 'AND p.sid IN (SELECT pokemon_sid FROM pokemon_types WHERE type_name = ?)' : ''}
    ORDER BY p.sid ASC
    LIMIT ?
  `;
  // No search term (team builder fetching all) returns everything; otherwise
  // cap the result set for search performance.
  const params = [`%${searchTerm}%`];
  if (type) params.push(type);
  params.push(searchTerm === '' ? 2000 : 300);

  res.json(groupTypes(await query(sql, params)));
});

router.get('/types', async (req, res) => {
  res.json(await query('SELECT name AS type_name FROM types ORDER BY name'));
});

router.get('/pokemon/:id', async (req, res) => {
  const id = req.params.id;

  const pokemonRows = await query('SELECT sid AS id, name FROM pokemon WHERE sid = ? LIMIT 1', [id]);
  if (pokemonRows.length === 0) return res.status(404).json({ error: 'Not found' });
  const pokemon = pokemonRows[0];

  const [typeRows, abilityRows, statRows, moveRows] = await Promise.all([
    query('SELECT type_name, type_name1 FROM pokemon_types WHERE pokemon_sid = ?', [id]),
    query('SELECT ability_name FROM pokemon_abilities WHERE pokemon_sid = ?', [id]),
    query('SELECT hp, attack, sp_atk, defence, sp_def, spd FROM bst WHERE pokemon_sid = ? LIMIT 1', [id]),
    query(
      `SELECT m.code, m.name, m.type_name AS type, m.power, m.accuracy, m.category
       FROM pokemon_moves pm JOIN moves m ON pm.move_code = m.code
       WHERE pm.pokemon_sid = ? LIMIT 500`,
      [id]
    ),
  ]);

  pokemon.types = Array.from(new Set(typeRows.flatMap((r) => [r.type_name, r.type_name1]).filter(Boolean).map((t) => String(t).trim())));
  pokemon.abilities = abilityRows.map((r) => r.ability_name);
  const s = statRows[0] || {};
  pokemon.stats = { hp: s.hp, attack: s.attack, sp_atk: s.sp_atk, defence: s.defence, sp_def: s.sp_def, spd: s.spd };
  pokemon.moves = moveRows.map((r) => ({ code: r.code, name: r.name, type: r.type, power: r.power, accuracy: r.accuracy, category: r.category }));

  res.json(pokemon);
});

router.get('/pokemon/:id/moves', async (req, res) => {
  res.json(
    await query(
      `SELECT m.code, m.name, m.type_name AS type, m.power, m.accuracy, m.category
       FROM pokemon_moves pm JOIN moves m ON pm.move_code = m.code
       WHERE pm.pokemon_sid = ? ORDER BY m.name`,
      [req.params.id]
    )
  );
});

router.get('/pokemon/:id/abilities', async (req, res) => {
  const rows = await query('SELECT ability_name FROM pokemon_abilities WHERE pokemon_sid = ? ORDER BY ability_name', [req.params.id]);
  res.json(rows.map((r) => r.ability_name));
});

router.get('/moves/:code', async (req, res) => {
  const rows = await query('SELECT code, name, type_name AS type, power, accuracy, category, effect FROM moves WHERE code = ? LIMIT 1', [req.params.code]);
  if (rows.length === 0) return res.status(404).json({ error: 'Move not found' });
  res.json(rows[0]);
});

router.get('/items', async (req, res) => {
  res.json(await query('SELECT item_no, name FROM items ORDER BY name LIMIT 500'));
});

router.get('/natures', async (req, res) => {
  const rows = await query('SELECT name FROM nature ORDER BY name');
  res.json(rows.map((r) => r.name));
});

module.exports = router;
