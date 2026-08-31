# Database configuration

slurper uses [knex](https://knexjs.org) exclusively for schema (migrations) and queries - application code never contains driver-specific SQL, so MySQL, PostgreSQL, and SQLite are all first-class. The driver is selected entirely by the **shape of `DATABASE_URL`** - there's no separate `DB_CLIENT` switch to keep in sync.

| `DATABASE_URL` looks like...                                | Engine                                        | Status                                                                                                                    |
| ----------------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `mysql://user:pass@host:3306/db`                            | MySQL / MariaDB (`mysql2` driver)             | Default in `docker-compose.yml`.                                                                                          |
| `postgres://user:pass@host:5432/db` (or `postgresql://...`) | PostgreSQL (`pg` driver)                      | Fully supported, verified against Postgres 16.                                                                            |
| `./relative/path.sqlite3` or `../path.sqlite3`              | SQLite (`better-sqlite3` driver), file-backed | Supported for local dev and the automated test suite. **Not included in the production Docker image** - see caveat below. |
| `:memory:` exactly                                          | SQLite, in-memory                             | Only useful for tests - data vanishes on restart.                                                                         |

`DATABASE_URL` is **required**; both the running app (`src/db/knex.ts`) and the migration CLI (`knexfile.ts`) resolve it through the same shared logic (`src/db/connection.ts`), so they always agree on which database they're pointed at - set it once and both `npm start` and `npm run migrate` use it.

## Examples

### MySQL

```
DATABASE_URL=mysql://slurper:slurper@127.0.0.1:3306/slurper
```

### PostgreSQL

```
DATABASE_URL=postgres://slurper:slurper@127.0.0.1:5432/slurper
```

**Postgres-specific note:** the `download_files.size_bytes` column is a `bigint`. The `pg` driver returns `bigint` values as **strings**, not numbers, to avoid silent precision loss above `Number.MAX_SAFE_INTEGER` - so `sizeBytes` in `GET /downloads/:id` responses will be a JSON string (e.g. `"41791"`) when running on Postgres, vs. a JSON number on MySQL/SQLite. This is deliberate driver behavior, not a bug; if you have a client that needs a strict numeric type, parse it there.

### SQLite

```
DATABASE_URL=./data/slurper.sqlite3
```

The path is resolved relative to the process's working directory. Always use a real file path in anything long-lived - `DATABASE_URL=:memory:` (exactly that string, no path) is only useful for throwaway/test runs since the database disappears when the process exits.

**Production caveat:** `better-sqlite3` is currently a `devDependency`, not a `dependency` - it's pulled in for the fast, portable integration test suite, and the Dockerfile runs `npm ci --omit=dev`, so the production image does **not** include it. Running `DATABASE_URL=./data/slurper.sqlite3` locally via `npm start` works fine (all deps are installed). To run SQLite in a Docker/production build, move `better-sqlite3` to `dependencies` in `package.json` first.

## Running migrations

```sh
npm run migrate              # runs against whatever DATABASE_URL resolves to
npm run migrate:make <name>  # scaffold a new migration
```

Export the same `DATABASE_URL` you use for `npm start` before running `npm run migrate` (or source it from the same `.env`) - there's no separate migration-only connection config.

In Docker, migrations run automatically as part of the `app` container's startup command; see [docs/deployment.md](deployment.md). `index.ts` also auto-runs `knex.migrate.latest()` on boot if it detects the `config` table doesn't exist yet (a fresh, unmigrated database), so a first `npm start` against an empty database will self-migrate - `npm run migrate` remains the explicit way to apply _new_ migrations to an already-initialized database (e.g. after an upgrade).

## Switching databases on an existing deployment

There is no built-in data migration path between engines - switching `DATABASE_URL` to a different engine points the app at a **different, empty** database (until you run migrations against it). To move existing data from one engine to another, use each engine's own export/import tooling (`mysqldump`, `pg_dump`, etc.) against the schema created by slurper's migrations, or a generic ETL tool - this is not something slurper automates.

## Why no raw SQL

All migrations use `knex.schema.createTable(...)` exclusively (no `.raw()`), and all repository queries (`src/db/repositories/*.ts`) use the knex query builder. The two places drivers genuinely differ and the app code has to account for it explicitly:

- **JSON columns**: `pg`/`mysql2` return JSON columns as parsed objects; `better-sqlite3` returns them as raw strings. `src/db/json.ts`'s `parseJsonColumn`/`serializeJsonColumn` normalize this in every repository - never read a `json`-typed column directly without going through those helpers if you're extending the schema.
- **Auto-increment ids on insert**: `mysql2` and older `better-sqlite3` return `[insertId]` from `.insert(data, "id")`; `pg` (and newer `better-sqlite3`) return `[{id: insertId}]`. `src/db/json.ts`'s `extractInsertedId` normalizes this - always use it after an insert rather than destructuring `[id]` directly.
