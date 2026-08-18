# spinnerette

A boilerplate webserver with Github as primary authentication.

## Quick start

Requires Node.js **v24.18.0+** (native TypeScript execution, no build step). If you use [nvm](https://github.com/nvm-sh/nvm):

```sh
nvm install
nvm use
```

Install dependencies and copy the example env file:

```sh
npm install
cp .env.example .env
```

Run migrations, then start the server:

```sh
npm run migrate
npm start
```

The server listens on `PORT` (default `3000`).

To become an admin, add your GitHub username to `ADMIN_GITHUB_LOGINS` in `.env` **before** your first login - see [docs/auth.md](docs/auth.md#becoming-an-administrator) for full detail on how this works and how to promote a user after the fact.

## Documentation

- [docs/auth.md](docs/auth.md) - OAuth setup, API tokens, roles, becoming an administrator
- [docs/database.md](docs/database.md) - configuring MySQL, Postgres, or SQLite
- [docs/deployment.md](docs/deployment.md) - Docker, environment variables, operational notes
- [docs/development.md](docs/development.md) - running tests, adding a Downloader/Filer, native-TS constraints
- [docs/project-layout.md](docs/project-layout.md) - project layout
