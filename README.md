# fullstack-devop-COM619

Solent Spoon is a recipe sharing web app built as our group project for the COM619
DevOps module at Solent University. Users can browse and search recipes, sign up,
post their own recipes, and like, comment on and favourite other people's recipes.

## Features

- Home page with search, filter chips (tags and max cooking time), sorting and paging.
- Recipe page with ingredients, steps, a servings stepper that scales the amounts,
  likes and comments (comments can be edited or deleted by their author).
- Sign up, log in and log out using a session cookie.
- Create and edit recipes, with an optional cover photo. Recipes can be made private
  so only the author can see them. Authors can also delete their recipes.
- Profile page with your own recipes, your favourites, and settings for your bio
  and profile picture.
- Dark mode toggle in the header.
- Works on phones, with a bottom navigation bar on small screens.

## Project layout

- `client/`: React frontend built with Vite.
- `server/`: Next.js recipe API backed by PostgreSQL.
- `server/legacy-express/`: preserved Express starter application.
- `.github/`: CI/CD workflows and Dependabot config.
- `docker-compose.yml`: runs the database, API and frontend together.
- `neon.ts`: Neon (shared PostgreSQL) project config.

## Run the recipe backend

### Shared Neon database

The root `neon.ts` declares the PostgreSQL setup. The local `.neon` project link
and all private environment files are ignored by Git. Use Node.js 22.20+ if you
also want the Neon CLI's skill installer (the app supports 22.14+).

After installing the Neon CLI and signing in with an account granted access to
the team project, run these commands from the repository root:

```powershell
neon init -y --org-id org-orange-grass-56644865 --project-id silent-dawn-91380707 --branch production --services postgres
neon deploy
npm run neon:env
```

`neon deploy` writes Neon variables at the root; `npm run neon:env` pulls them
into `server/.env.local`, where Next.js and the migration scripts read them.
Set `APP_URL` and `RATE_LIMIT_SECRET` there using `server/.env.example` as a guide.
Keep credentials private. `DATABASE_URL` uses Neon's pool for API traffic;
`DATABASE_URL_UNPOOLED` is used for migrations because they hold a session lock.

```powershell
npm ci
npm --prefix server ci
npm --prefix client ci
npm run db:migrate
npm run build
npm start
```

The root build command builds both apps; root start runs the backend on port 3000.
Run the frontend separately using the instructions below. Neon hosts the shared
database; these commands do not publish the frontend or Next.js server online.
Existing Docker data is not automatically copied into Neon.

For an isolated API smoke test, create a temporary Neon branch, pull its variables
into `server/.env.neon-verification`, and apply migrations using that file. Start
the built backend with that same file and `APP_URL=http://localhost:3199` on port
3199, then run from `server/`:

```powershell
node --env-file=.env.neon-verification scripts/neon-smoke.mjs
```

This verifies authentication, persisted database writes, recipe CRUD (create,
read, update, delete), favorites, and logout. It removes its account and recipe;
use a disposable branch because authentication rate-limit records may remain.

### Local PostgreSQL

Use Node.js 22.14+ and PostgreSQL 14+. From the repository root in PowerShell:

```powershell
cd server
npm ci
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
```

Configure `server/.env.local` with your own `DATABASE_URL`, `APP_URL`, and `RATE_LIMIT_SECRET`. Keep this file private. With your shell still in `server/`, apply migrations to the intended database and start the API:

```powershell
npm run db:migrate
npm run dev
```

The default API address is `http://localhost:3000` and `http://localhost:3000/api/health` is a quick way to check it is up. `APP_URL` is the browser origin (port 5173 when using Vite), not necessarily the API address. If the API port changes, update the Vite proxy target. Standalone API examples using Origin port 3000 require `APP_URL=http://localhost:3000`; with Vite, send Origin port 5173 instead. See [the backend guide](server/README.md) for API endpoints, dataset imports, tests, and production setup.

Migrations live in `server/database/migrations` (001 to 007). They are checksummed, so add a new file instead of editing one that has already been applied.

To invoke scripts from the repository root without changing directories, use commands such as `npm --prefix server run dev` or `npm --prefix server run build`.

## Run the frontend

The frontend is in `client/` (React 19, React Router 7, Vite). Start the backend
first, and set `APP_URL=http://localhost:5173` in `server/.env.local`. Then in a
second terminal:

```powershell
cd client
npm ci
npm run dev
```

Open `http://localhost:5173`. The Vite dev server runs on port 5173 and proxies
`/api` to the backend on `http://localhost:3000`, keeping the browser's Origin and
cookies. Use `localhost` consistently: changing the hostname or port changes the
allowed origin and logins will fail.

Other commands from `client/`:

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server on port 5173 |
| `npm test` | Run the unit tests once (Vitest) |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run lint` | Lint with oxlint |
| `npm run build` | Build to `client/dist` |
| `npm run preview` | Preview the build on port 5173 with the same proxy |
| `npm run test:e2e` | Playwright browser tests in `client/tests` |
| `npm run cy:open` / `npm run cy:run` | Cypress tests in `client/cypress/e2e` |

All requests to the API go through `client/src/lib/api.js`, which sends them to
`/api`, keeps the session cookie and sends the user back to login when the session
expires. Searches are sent as `q` after a 300 ms debounce and use the backend's
full-text search.

### Client folder structure

```text
client/
  src/
    App.jsx          routes, footer and bottom nav
    main.jsx         entry point
    index.css        all the styles (colours from the Figma design)
    pages/           Home, RecipeDetail, CreateRecipe (also used for edit), Login, Signup, Profile
    components/      Header, BottomNav, RecipeCard, RecipeList, Comments, LikeButton, FavouriteButton, etc.
    lib/             api.js (fetch wrapper), auth.js, useApi.js
    data/            small local helpers (preferences, thumbnail colours) and old placeholder data
    tests/           Vitest + Testing Library tests, helpers.jsx has the shared mocks
    setupTests.js    jest-dom matchers and cleanup between tests
  tests/             Playwright tests
  cypress/           Cypress tests
  public/            logo and favicon
  Dockerfile         builds the app and serves it with Nginx
  nginx.conf         serves the SPA and forwards /api to the server container
```

For production, serve `client/dist` and reverse-proxy `/api` under one HTTPS origin,
set `APP_URL` to that origin, and configure the frontend host's SPA fallback. The
included `nginx.conf` already does this for Docker.

## Tests

- Client unit tests: `npm test` in `client/` runs the Vitest tests in `client/src/tests`
  using jsdom. The API is mocked, so no backend is needed.
- Server unit tests: `npm test` in `server/` uses Node's built-in test runner and
  needs no database.
- Server integration tests: `npm run test:integration` in `server/` needs a disposable
  PostgreSQL database and a running API. See [the backend guide](server/README.md#verification).
- Browser tests (Playwright): start both apps against a disposable database, then run
  `npx playwright install chromium` and `npm run test:e2e` in `client/`. They use real
  API records and leave test accounts behind. `E2E_BASE_URL` and `E2E_API_URL`
  override the defaults of ports 5173 and 3000.
- Cypress: `npm run cy:run` in `client/` runs against the Docker app on port 8080 by
  default. Set `CYPRESS_BASE_URL=http://localhost:5173` to use Vite instead.

`npm test` at the repository root runs the server and client unit tests together.

## Docker

`docker-compose.yml` runs the whole app: PostgreSQL 17, a one-off migration job, the
Next.js API and the built React app served by Nginx.

```powershell
Copy-Item .env.example .env
docker compose up --build
```

In `.env`, set a random `RATE_LIMIT_SECRET` of at least 32 characters and set
`DATABASE_URL`. To use the database container, that is
`postgresql://postgres:postgres@db:5432/recipes` (match the `POSTGRES_*` values).
Then open `http://localhost:8080`. The API is also published on port 3000, so
`http://localhost:3000/api/health` works. Data is kept in the `pgdata` volume.

## CI/CD

The workflows are in `.github/workflows`:

- `client-ci.yml` (Hussain Client CI): runs on pushes that change `client/` and on
  pull requests into `main`. It installs with `npm ci`, then runs lint, tests and build.
- `server-ci.yml` (Backend CI): runs on pushes and pull requests that change `server/`
  or the root `package.json`, and can be started by hand. It runs the unit tests,
  the build and a type check. It does not touch a database or any secrets.
- `deploy.yml` (Deploy to Azure VM): runs after either CI workflow finishes. If the
  run passed and was on `main`, it connects to the Azure VM over SSH, pulls `main`
  and restarts the app with `docker compose down` and `docker compose up --build -d`.
  It needs the `VM_HOST`, `VM_USER` and `VM_SSH_KEY` repository secrets.

So a change merged into `main` is tested first and only deployed if CI passes.

## Dependabot and security

`.github/dependabot.yml` checks the `client` and `server` npm packages and the GitHub
Actions every week. Updates are grouped into one pull request per folder, so they go
through the same CI as everything else before being merged.

Please don't report security problems in a public issue. See [SECURITY.md](SECURITY.md)
for how to report them privately.

## Branching and pull requests

- `main` is the default branch and is what gets deployed. Don't push straight to it.
- Each person works on their own branch (for example `hussain-frontend-branch`).
- When a piece of work is ready, open a pull request into `main`. CI has to pass
  before it is merged.
- Pull `main` into your branch regularly so merge conflicts stay small.
- Never commit `.env` or `.env.local` files. Only the `.env.example` templates are tracked.

## Preserved Express starter

From the repository root, run the original starter independently:

```powershell
cd server/legacy-express
npm ci
npm start
```

It serves its original `/` and `/about` pages at `http://localhost:5000`. The recipe API lives in `server/`.

## Team

- Hussain ([@hussainjaura](https://github.com/hussainjaura)): frontend and Figma design
- [@Damianpiwowarczyk](https://github.com/Damianpiwowarczyk)
- [@MatthewStapley](https://github.com/MatthewStapley)
- [@N3dd3v](https://github.com/N3dd3v)

## Licence

Apache 2.0, see [LICENSE](LICENSE).
