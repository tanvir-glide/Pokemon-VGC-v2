const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3310),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '123456',
  database: process.env.DB_NAME || 'PokemonVGC',
  waitForConnections: true,
  connectionLimit: 10,
});

// Run a query and resolve with the rows.
const query = (sql, params) => pool.query(sql, params).then(([rows]) => rows);

// Wait for MySQL to accept connections so the backend starts cleanly while
// the database is still booting (e.g. on first `docker compose up`).
async function waitForDatabase(attempts = 30, delayMs = 2000) {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      await query('SELECT 1');
      console.log(`Connected to MySQL database ${process.env.DB_NAME || 'PokemonVGC'}`);
      return;
    } catch (err) {
      if (attempt === attempts) {
        console.error('Giving up on database connection:', err.message);
        throw err;
      }
      console.error(`Database connection failed (attempt ${attempt}):`, err.message);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

module.exports = { pool, query, waitForDatabase };
