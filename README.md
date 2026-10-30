# fullstack-devop-COM619

## Project layout

- `client/`: React frontend built with Vite.
- `server/`: Next.js recipe API backed by PostgreSQL.
- `server/legacy-express/`: preserved Express starter application.

## Run the recipe backend

For the React frontend, set `APP_URL=http://localhost:5173` in `server/.env.local`.
Start the backend on port 3000 using the instructions below. In a second terminal,
run `npm ci` and `npm run dev` from `client/`, then open `http://localhost:5173`.
Vite proxies `/api` to the backend and preserves the browser's Origin and cookies.
Use `localhost` consistently: changing the hostname or port changes the allowed origin.

Frontend requests now use `client/src/lib/api.js`. The homepage fetches paginated
recipes and sends searches as `q` after a 300 ms debounce. Search uses backend
full-text matching, not substring matching of sample data. Recipe details fetch
ingredients/instructions, account forms POST JSON, and profile lists fetch the
signed-in user's authored/saved recipes. Save/unsave buttons use PUT/DELETE. Loading,
empty and error states are displayed, and expired sessions return the user to login.
The old `client/src/data/recipes.js` is no longer imported by any page.

`npm run preview` in `client/` uses the same port/proxy to preview a frontend build.
For production, serve `client/dist` and reverse-proxy `/api` under one HTTPS origin,
set `APP_URL` to that origin, and configure the frontend host's SPA fallback.

Browser tests: start both apps against a disposable database, then run
`npx playwright install chromium` and `npm test` in `client/`. Tests use real API
records, verify search/detail/profile/auth/favorites and simulate a network failure.
They remove their recipe but leave test accounts in that disposable database.
`E2E_BASE_URL` and `E2E_API_URL` override the defaults of ports 5173 and 3000.
Frontend validation commands are `npm run lint` and `npm run build`.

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

The default API address is `http://localhost:3000`. `APP_URL` is the browser origin (port 5173 when using Vite), not necessarily the API address. If the API port changes, update the Vite proxy target. Standalone API examples using Origin port 3000 require `APP_URL=http://localhost:3000`; with Vite, send Origin port 5173 instead. See [the backend guide](server/README.md) for API endpoints, dataset imports, tests, and production setup.

To invoke scripts from the repository root without changing directories, use commands such as `npm --prefix server run dev` or `npm --prefix server run build`.

## Preserved Express starter

From the repository root, run the original starter independently:

```powershell
cd server/legacy-express
npm ci
npm start
```

It serves its original `/` and `/about` pages at `http://localhost:5000`. The recipe API lives in `server/`.

## After merging the backend move

Pull the team branch, install the backend dependencies in `server/`, and place your private environment file at `server/.env.local`. Update IDE run configurations to use `server/` as their working directory. Coordinate with the team before merging to avoid conflicting work on the old paths.
