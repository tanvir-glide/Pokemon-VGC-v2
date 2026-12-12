# PokemonVGC

Team project: a Pokémon VGC toolkit (Pokédex, team builder, damage calculator, gym/Elite Four tracker) with an Express + MySQL backend.

## Run locally with Docker

Requires [Docker Desktop](https://www.docker.com/products/docker-desktop/). No Node.js or MySQL installation needed.

```bash
cp .env.example .env   # optional, defaults work out of the box
docker compose up --build
```

Then open **http://localhost:3000**; the site (homepage, Pokédex, team builder, damage calc, gym tracker) is served from there.

- The MySQL container auto-creates the `PokemonVGC` database and applies any `.sql` files found in [`db/init/`](db/init) **on first start** (data is kept in the `db_data` volume afterwards).
- The repo ships a schema-only dump (`db/init/01-schema.sql`) inferred from the code. If you have a full dump of the real database (Pokémon, moves, gyms, etc.), drop the `.sql` file into `db/init/` and run `docker compose down -v && docker compose up --build` so it loads into a fresh volume.
- **Schema changes only apply to fresh volumes.** Because the init SQL runs on first start only, run `docker compose down -v && docker compose up --build` after pulling changes that touch `db/init/` (e.g. the foreign keys on the `teams` chain).
- MySQL is reachable on your machine at `localhost:3310` (user `root`, password from `.env`) for inspecting data.

Useful commands:

```bash
docker compose up -d          # run in the background
docker compose logs -f app    # follow backend logs
docker compose down           # stop (data persists in the db_data volume)
docker compose down -v        # stop and wipe the database
```

## Run without Docker (as before)

Requires Node.js and a local MySQL server on port `3310` (host/user/password/database are configurable via `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`).

```bash
cd backend
npm install
npm start
```

## Backend layout

```
backend/
  server.js                 # app setup, static files, error middleware
  db.js                     # mysql2/promise pool + waitForDatabase
  auth.js                   # JWT signing, authMiddleware, requireRole
  players.js                # ensurePlayer helper (player row per user)
  routes/
    authRoutes.js           # register / login / refresh / logout
    pokemonRoutes.js        # pokedex, search, types, moves, items, natures
    dmgcalcRoutes.js        # damage calculator
    progressRoutes.js       # gyms, Elite Four, progress + admin date fixes
    teamRoutes.js           # team save/load/list/delete (transactional)
    favoriteRoutes.js       # favourite Pokémon
    adminRoutes.js          # user list, role management
```

The frontend shares `Public/js/common.js` (sidebar, toasts, date helper) and `Public/js/auth.js` (tokens, `authFetch` with single-flight refresh) across all pages.
