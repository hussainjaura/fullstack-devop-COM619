# fullstack-devop-COM619

## Project layout

- `client/`: React frontend built with Vite.
- `server/`: Next.js recipe API backed by PostgreSQL.
- `server/legacy-express/`: preserved Express starter application.

## Run the recipe backend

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

The default API address is `http://localhost:3000`. If you choose another port, make `APP_URL` match it. See [the backend guide](server/README.md) for API endpoints, dataset imports, tests, and production setup.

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
