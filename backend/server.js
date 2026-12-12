require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const { waitForDatabase } = require('./db');

const authRoutes = require('./routes/authRoutes');
const pokemonRoutes = require('./routes/pokemonRoutes');
const dmgcalcRoutes = require('./routes/dmgcalcRoutes');
const progressRoutes = require('./routes/progressRoutes');
const teamRoutes = require('./routes/teamRoutes');
const favoriteRoutes = require('./routes/favoriteRoutes');
const adminRoutes = require('./routes/adminRoutes');

const app = express();
app.use(cors());
app.use(express.json());

const publicPath = process.env.PUBLIC_DIR || path.resolve(__dirname, '../Public');
app.use(express.static(publicPath));

app.get('/', (req, res) => res.send('Backend is running'));

app.use(authRoutes);
app.use(pokemonRoutes);
app.use(dmgcalcRoutes);
app.use(progressRoutes);
app.use(teamRoutes);
app.use(favoriteRoutes);
app.use(adminRoutes);

// Single error shape for every unhandled failure. Express 5 forwards
// rejected promises from async handlers here.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  if (res.headersSent) return next(err);
  res.status(500).json({ error: 'Server error' });
});

const port = process.env.PORT || 3000;

(async () => {
  await waitForDatabase();
  app.listen(port, () => {
    console.log(`Server running on http://localhost:${port}`);
  });
})().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});
