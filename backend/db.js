const mysql = require('mysql2');

const db = mysql.createConnection({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3310),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '123456',
  database: process.env.DB_NAME || 'PokemonVGC'
});

// Retry connection so the backend starts cleanly while MySQL is still
// booting up (e.g. in docker compose on first run).
(function connectWithRetry(attempt = 1) {
  db.connect((err) => {
    if (err) {
      console.error(`Database connection failed (attempt ${attempt}):`, err.message);
      if (attempt < 30) {
        setTimeout(() => connectWithRetry(attempt + 1), 2000);
      } else {
        console.error('Giving up on database connection.');
        process.exit(1);
      }
      return;
    }
    console.log(`Connected to MySQL database ${process.env.DB_NAME || 'PokemonVGC'}`);
  });
})();

module.exports = db;
