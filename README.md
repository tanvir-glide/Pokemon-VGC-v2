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
