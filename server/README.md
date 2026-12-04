# Recipes Backend — Developer Guide

A REST API built with **Node.js, Next.js App Router, TypeScript, and PostgreSQL**. PostgreSQL stores all application data. The `pg` package is its connection driver; React and React DOM are required Next.js dependencies. There is no additional web framework, ORM, authentication service, or frontend.

Features: account registration/login/logout, revocable sessions, editable profiles and validated avatars, public recipe browsing and full-text search, author-only recipe editing/deletion, paginated comments, private saved recipes, public like counts with personalised like state, validation, pagination, and versioned SQL migrations.

## Recipe likes

Apply pending migrations with `npm run db:migrate` before running the updated API. Migrations `005_recipe_comments.sql` and `006_user_profiles.sql` add comments and extend the existing users table. No separate profile table is needed. Readiness returns 503 when the required comments or profile schema is missing.

## Profile and comment safeguards

- `GET /api/me` reads the signed-in profile; `PATCH /api/me` updates supplied name, email or bio fields. Email changes require `currentPassword`. Each account can attempt 10 email changes per 15 minutes, including failed attempts. Excess attempts return 429 with `Retry-After`. Name-only and bio-only changes remain available.
- Email writes check that the email and password hash still match the values read before authorization. Concurrent changes return 409 `PROFILE_CHANGED`; reload the profile before retrying. Failed password checks cannot roll back the attempt counter.
- `PUT /api/me/avatar` accepts a raw PNG, JPEG or WebP body up to 2 MiB. Sharp fully decodes the upload, rejects invalid images, animation, more than 16 million pixels or sides over 8192 pixels, and stores a 256 by 256 WebP without source metadata. `DELETE /api/me/avatar` removes it. Invalid uploads preserve the existing avatar.
- `GET /api/recipes/{id}/comments?page=1&limit=20` returns `{ data, pagination: { page, limit, total, totalPages } }`. The default is 20, the maximum is 100 and page is bounded to 100000. Comments use oldest-first order with the ID as a tie-breaker. The UI has previous/next controls and uses the total count rather than the current page length.
- `POST /api/recipes/{id}/comments` allows 20 attempts per account per 15 minutes across all recipes. Excess attempts return 429 with `Retry-After`. Existing author-only PATCH and DELETE restrictions remain in place.
- Both new limits use the existing `auth_rate_limits` table and cleanup command. No new migration is required for these safeguards. The included Nginx proxy sets `client_max_body_size 2m`, matching avatar uploads; the API still caps JSON requests at 64 KiB.

The integration suite covers profile rate-limit concurrency and expiry, stale email writes, invalid-avatar preservation, comment pagination and ownership. Run it only with `TEST_DATABASE_URL` pointing to a disposable database and `TEST_BASE_URL` to a server using that same database.

| Method and path | Behaviour |
| --- | --- |
| `PUT /api/recipes/{id}/like` | Requires a session; adds the current user's like. Returns `204`, including repeat requests. |
| `DELETE /api/recipes/{id}/like` | Requires a session; removes only the current user's like. Returns `204`, including an already-unliked recipe. |

Both accept numeric recipe IDs or legacy UUIDs and need no request body. Both return `401` without a valid session, `400` for malformed IDs, and `404` for a missing recipe. Existing same-origin write protection also applies. Authors may like their own recipes.

Recipe detail, public lists, private recipe/favourite lists, and create/update responses include `likeCount` (number) and `likedByMe` (boolean). Public reads remain available anonymously; absent, invalid or expired sessions produce `likedByMe: false`. Valid sessions personalise that field. Database errors are not treated as anonymous sessions. Responses use the existing `no-store` cache policy.

Likes and favourites are independent. The database prevents duplicate likes, removes likes when their user or recipe is deleted, and computes counts from stored rows. Concurrent duplicate likes cannot inflate the count; simultaneous like/unlike requests have no guaranteed ordering, so clients should serialise changes for the same recipe.

See [the ERD and SQL review](docs/recipe-likes.md). Integration coverage in `tests/integration.test.ts` includes authentication, concurrent repeats, public/personalised results, user isolation, numeric/UUID IDs, origin checks, and cascade deletion.

This README covers the backend: how to run it, how requests reach PostgreSQL, what each source file owns, and how to test it. The API returns JSON and has no user interface. MongoDB is not used in this implementation.

## Understand the code first

A request enters a `route.ts` file under `src/app`. Its exported name (`GET`, `POST`, `PATCH`, `PUT`, or `DELETE`) determines the HTTP method handled by Next.js. A folder named `[id]` represents a recipe ID from the URL. The `@/` import prefix points to `src/` through `tsconfig.json`.

Most routes are wrapped in `endpoint()` from `src/lib/http.ts`. That wrapper checks the origin of write requests, assigns a request ID, prevents response caching, and turns exceptions into consistent JSON errors. The root API index and health probe use their own simple responses.

For example, `POST /api/recipes` follows this path:

1. `src/app/api/recipes/route.ts` receives the request through `endpoint()`.
2. `requireUser()` in `auth.ts` checks the cookie against an unexpired PostgreSQL session. The returned account supplies the author ID.
3. `readJson()` consumes the body within the size limit. `recipeInput()` then checks its fields; TypeScript types alone cannot validate incoming JSON at runtime.
4. `createRecipe()` in `recipes.ts` inserts the validated data through `db.ts`. SQL values use `$1`, `$2`, and other placeholders so input remains separate from SQL syntax.
5. The route returns the saved recipe as JSON with status `201`. Expected failures use `ApiError`; unexpected failures produce a generic `500` response.

Authentication answers **who is making the request**. Ownership checks answer **whether that account may change this recipe**. The UPDATE and DELETE statements check ownership directly, rather than relying on an earlier read that could become stale.

### Database relationships

| Table | Why it exists |
| --- | --- |
| `users` | Stores account identity and salted password hashes. Emails are unique and normalized to lowercase. |
| `sessions` | Associates a hashed random token with a user and an expiry time. Deleting a session revokes access immediately. |
| `recipes` | Stores public recipe content and its author. Ingredients use JSONB for structured quantities/units; instructions and tags use PostgreSQL arrays. |
| `favorites` | Connects users to saved recipes. The combined user/recipe primary key prevents duplicate saves. |
| `recipe_likes` | Connects users to liked recipes. The combined user/recipe primary key prevents duplicate likes; counts are public. |
| `auth_rate_limits` | Shares login and registration attempt counts across backend instances. |
| `schema_migrations` | Records applied migration filenames and checksums; created by the migration runner. |

One user can author many recipes and have many sessions. Favorites form a many-to-many relationship between users and recipes. Foreign keys with `ON DELETE CASCADE` remove dependent records when an account or recipe is deleted. The generated recipe search document and its GIN index support title/description search; the tag index supports tag filtering.

### Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Starts the development API server. |
| `npm run build` | Builds the backend for production. |
| `npm start` | Serves the existing production build. |
| `npm run typecheck` | Checks application TypeScript without emitting JavaScript. |
| `npm run db:migrate` | Applies pending SQL migrations and records their checksums. |
| `npm run db:import-foodcom -- <csv-path> --dry-run` | Validates the Food.com dataset without changing the database. |
| `npm run db:import-foodcom -- <csv-path>` | Imports or updates Food.com rows in batches; reruns do not duplicate source IDs. |
| `npm run db:cleanup` | Deletes expired session and rate-limit rows. |
| `npm test` | Compiles and runs unit tests without a database. |
| `npm run test:integration` | Runs the API/database lifecycle tests against an explicitly configured test server. |

## Run locally

You need Node.js 22.14+ and PostgreSQL 14+. Create an empty database using pgAdmin or `psql`:

```sql
CREATE DATABASE recipes;
```

From the repository root in PowerShell, enter `server/`. Run the remaining commands in this guide from that directory unless stated otherwise:

```powershell
cd server
npm ci
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
```

If you are already in `server/`, skip `cd server`. The private configuration belongs at `server/.env.local`; update IDE run configurations to use `server/` as their working directory. From the repository root, `npm --prefix server run dev` is an alternative to changing directories.

Edit `server/.env.local` with your database user/password and database name:

```dotenv
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/recipes
APP_URL=http://localhost:3000
RATE_LIMIT_SECRET=generate-at-least-32-random-characters
```

URL-encode special characters in the connection-string password. Keep `.env.local` private; it is git-ignored. The migration scripts load `.env.local` and then `.env`; existing process environment variables take precedence.

```powershell
npm run db:migrate
npm run dev
```

Open `http://localhost:3000` for the endpoint index, or request `GET /api/health` to verify database readiness. Health returns `503` if the database is unavailable or not migrated. No database is needed to compile the app.

If this computer's `npm` launcher reports a missing `AppData\Roaming\npm\...\npm-cli.js`, the bundled CLI can be invoked directly:

```powershell
node 'C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js' install
node 'C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js' run db:migrate
node 'C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js' run dev
```

## Preserved Express starter

The previous Express application and its package files are in `server/legacy-express/`. To run it independently, start from the repository root:

```powershell
cd server/legacy-express
npm ci
npm start
```

It serves the original `/` and `/about` pages on port 5000. The recipe API described in this guide runs from `server/` on port 3000 by default.

## Import the Food.com recipe dataset

After setting `DATABASE_URL`, apply the schema migration and validate the CSV first:

```powershell
npm run db:migrate
npm run db:import-foodcom -- 'C:\path\to\recipes.csv' --dry-run
```

When the dry run reports the expected valid row count, run the import:

```powershell
npm run db:import-foodcom -- 'C:\path\to\recipes.csv'
```

The importer streams quoted CSV records (including embedded newlines), writes 500 rows per transaction, and keys imports by dataset and source recipe ID. Re-running it updates those rows instead of adding duplicates. Source author, category, rating, review count, publication date, yield, and every decoded source column are retained. Recipe details include these source fields as `sourceDataset`, `sourceRecipeId`, `recipeCategory`, `rating`, `reviewCount`, `sourcePublishedAt`, `recipeYield`, and `sourceData`. Search and pagination use the existing `/api/recipes` endpoints. Imported rows have a non-login dataset author; account users can save them but cannot edit or delete them.

The API-compatible ingredient and instruction arrays are bounded to the recipe schema. The complete original fields remain available in `sourceData`, so long or incomplete source entries are preserved even when those display arrays need a fallback or truncation.

## API

All paths start at your application origin. All recipe content is public. Only the author can modify/delete a recipe. Account emails and saved-recipe lists are private. Request bodies must be JSON and must fit within **64 KiB**. Unknown body fields and unknown/repeated list query parameters are rejected.

| Method | Path | Authentication | Purpose |
| --- | --- | --- | --- |
| GET | `/api/health` | No | Database readiness |
| POST | `/api/auth/register` | No | Create account and sign in |
| POST | `/api/auth/login` | No | Sign in |
| POST | `/api/auth/logout` | Optional | Revoke current session and clear cookie |
| GET | `/api/auth/me` | Yes | Current account |
| GET | `/api/recipes` | No | Search/list recipes |
| POST | `/api/recipes` | Yes | Create a recipe |
| GET | `/api/recipes/:id` | No | Full recipe with ingredients and instructions |
| PATCH | `/api/recipes/:id` | Author | Update any subset of recipe fields |
| DELETE | `/api/recipes/:id` | Author | Delete recipe and its saved references |
| GET | `/api/me/recipes` | Yes | Current user's recipes |
| GET | `/api/me/favorites` | Yes | Current user's saved recipes |
| PUT | `/api/recipes/:id/favorite` | Yes | Save recipe; safe to repeat |
| DELETE | `/api/recipes/:id/favorite` | Yes | Unsave recipe; safe to repeat |

### Accounts

Register with:

```json
{
  "name": "Ada",
  "email": "ada@example.com",
  "password": "a-long-unique-passphrase"
}
```

Registration accepts either `username` (used by the client) or `name`. Login uses only `email` and `password`. Names contain 1–80 characters. Registration passwords contain 12–128 characters and are never trimmed. Emails are trimmed and lowercased. Registration and login return `{ "data": { "id", "name", "username", "email", "createdAt" } }` and an HttpOnly session cookie; `username` and `name` contain the same value.

The session lasts seven days. Logout invalidates it in PostgreSQL immediately. API clients must retain the `Set-Cookie` value and send the session cookie on authenticated requests; the PowerShell example below uses a web session to do this. Registration and login each allow **10 attempts per email per 15 minutes**, shared across app instances. Both endpoints also share a limit of **100 attempts per client IP per 15 minutes** across email addresses. IPs are HMACed with `RATE_LIMIT_SECRET` before storage; configure a random secret of at least 32 characters and keep it stable across instances. A blocked request returns `429` with `Retry-After` in seconds. When deployed behind a proxy, configure it to overwrite `X-Forwarded-For`; otherwise callers can spoof the IP limit. If no valid client IP header is present, requests share an `unknown` bucket.

### Create a recipe

```json
{
  "title": "Tomato pasta",
  "description": "A simple weeknight dinner.",
  "ingredients": [
    { "name": "Pasta", "quantity": "200", "unit": "g" },
    { "name": "Tomatoes", "quantity": "3", "unit": "" },
    { "name": "Salt", "quantity": "to taste", "unit": "" }
  ],
  "instructions": [
    "Boil the pasta in salted water.",
    "Chop and simmer the tomatoes.",
    "Combine, season, and serve."
  ],
  "prepMinutes": 10,
  "cookMinutes": 20,
  "servings": 2,
  "difficulty": "easy",
  "tags": ["vegetarian", "italian"],
  "imageUrl": null
}
```

`title`, `ingredients`, `instructions`, `prepMinutes`, `cookMinutes`, `servings`, and `difficulty` are required when creating a recipe. `description` defaults to an empty string, `tags` to an empty array, and `imageUrl` to null. Ingredient `unit` is optional. Quantities are strings so fractions and “to taste” are supported.

Limits: title 160 characters; description 2,000; 1–100 ingredients (name 120, quantity 40, unit 40 characters); 1–100 instruction steps of up to 2,000 characters each; 0–10,080 minutes for each time field; 1–100 servings; difficulty `easy`, `medium`, or `hard`; up to 10 tags of 40 characters each. The whole request is still subject to the 64 KiB limit. Tags are lowercased and deduplicated. Images must be HTTPS URLs without embedded credentials; the backend stores the URL and does not fetch or upload images.

Creation returns `201`, a `Location` header, and `{ "data": recipe }`. Recipe responses use a numeric `id` for client URLs, include `time` as prep plus cook minutes, and expose the author's display name as `author`. They also include the detailed `authorDetails` object, prep/cook times, and timestamps. Recipe routes accept these numeric IDs and legacy UUIDs. `PATCH` accepts one or more of the same fields. Omitted fields remain unchanged; provided arrays replace the existing arrays. Send `imageUrl: null` to clear the image. Author IDs always come from the authenticated session.

### Search and pagination

```text
GET /api/recipes?q=tomato+pasta&tag=vegetarian&difficulty=easy&maxTime=30&page=1&limit=20
```

| Parameter | Meaning |
| --- | --- |
| `q` | English full-text search across title and description; 1–200 characters |
| `tag` | Exact tag match, normalized to lowercase |
| `difficulty` | `easy`, `medium`, or `hard` |
| `maxTime` | Maximum prep + cook time in minutes, including zero |
| `sort` | `newest` (default) or `quickest` (lowest prep + cook time first) |
| `authorId` | Author UUID |
| `page` | 1–100,000; default 1 |
| `limit` | 1–100; default 20 |

Filters combine with AND. Results default to newest first, with ID as a stable tie-breaker. Quickest sorting orders by total cooking time, then creation date and ID descending for stable ties. Sorting happens before pagination. Full-text search matches word forms, not arbitrary substrings. Lists return client-ready summaries containing `id`, `title`, `time`, `difficulty`, and `author`; fetch an individual recipe for ingredients and instructions. The same filters and sorting are available for `/api/me/recipes` and `/api/me/favorites`.

```json
{
  "data": [],
  "pagination": { "page": 1, "limit": 20, "total": 0, "totalPages": 0 }
}
```

### Errors

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "servings must be an integer from 1 to 100.",
    "requestId": "..."
  }
}
```

Status codes: `400` invalid input/JSON, `401` missing/expired login, `403` invalid browser origin, `404` missing recipe or non-owner mutation, `409` duplicate email, `413` oversized body, `415` non-JSON body, `429` auth rate limit, `500` unexpected failure. Logout, delete, save, and unsave return `204` with no JSON body. Framework-generated errors such as unsupported HTTP methods may use Next.js's default response format.

Write requests (POST, PUT, PATCH, DELETE) require an `Origin` header matching the origin of `APP_URL`, including requests from command-line clients. Missing or different origins return `403`.

## Try it in PowerShell

```powershell
$account = @{ name = 'Ada'; email = 'ada@example.com'; password = 'a-long-unique-passphrase' } | ConvertTo-Json
Invoke-RestMethod http://localhost:3000/api/auth/register -Method Post -Headers @{ Origin = 'http://localhost:3000' } -ContentType application/json -Body $account -SessionVariable recipeSession
Invoke-RestMethod http://localhost:3000/api/auth/me -WebSession $recipeSession

$recipe = @{
  title = 'Tomato pasta'
  ingredients = @(@{ name = 'Pasta'; quantity = '200'; unit = 'g' })
  instructions = @('Boil pasta.', 'Add tomato sauce and serve.')
  prepMinutes = 5
  cookMinutes = 15
  servings = 2
  difficulty = 'easy'
  tags = @('vegetarian')
} | ConvertTo-Json -Depth 5
$created = Invoke-RestMethod http://localhost:3000/api/recipes -Method Post -Headers @{ Origin = 'http://localhost:3000' } -ContentType application/json -Body $recipe -WebSession $recipeSession
Invoke-RestMethod "http://localhost:3000/api/recipes/$($created.data.id)/favorite" -Method Put -Headers @{ Origin = 'http://localhost:3000' } -WebSession $recipeSession
Invoke-RestMethod http://localhost:3000/api/me/favorites -WebSession $recipeSession
```

## Verification

```powershell
npm test
npm run typecheck
npm run build
```

Unit tests use Node's built-in test runner and exercise validation, password hashing, body limits, origin checks, and error responses.

Integration tests use **real PostgreSQL and a running Next.js server**. Create a separate disposable `recipes_test` database. In one terminal:

```powershell
$env:DATABASE_URL = 'postgresql://postgres:YOUR_PASSWORD@localhost:5432/recipes_test'
$env:APP_URL = 'http://localhost:3001'
npm run db:migrate
npm run dev -- --port 3001
```

In another terminal:

```powershell
$env:TEST_DATABASE_URL = 'postgresql://postgres:YOUR_PASSWORD@localhost:5432/recipes_test'
$env:TEST_BASE_URL = 'http://localhost:3001'
npm run test:integration
```

The tests cover registration, uniqueness, login/logout, session expiry, public search, pagination, ownership, PATCH validation, CSRF origin checks, idempotent favorites, cascade deletion, and persistent login throttling. They create uniquely named accounts and remove those accounts afterward. Expired rate-limit records are removed by the cleanup command. Never point the test app or suite at production.

## Deployment and operations

Run migrations once against the target PostgreSQL database, then `npm run build` and `npm start`. Set `DATABASE_URL`, `APP_URL`, and a stable, random `RATE_LIMIT_SECRET` of at least 32 characters in the runtime environment. Production requires HTTPS because cookies are marked Secure. Browser writes must originate from the configured `APP_URL`; cross-origin browser writes are deliberately rejected. When behind a proxy, ensure it strips client-supplied forwarding headers and sets `X-Forwarded-For` itself. Database TLS follows the PostgreSQL connection string; use your provider's certificate/SSL settings without disabling certificate validation.

Queries use bound parameters. Mutations scope ownership in SQL. Passwords use Node's scrypt with random salts. Only SHA-256 hashes of random 256-bit session tokens are stored in PostgreSQL. Responses containing application data disable caching. Each instance has a pool capped at 10 database connections; size the database capacity for the number of app instances.

Run `npm run db:cleanup` periodically to remove expired sessions and rate-limit records. It is an explicit command; no scheduler is installed. Migrations are checksummed, ordered, protected by a PostgreSQL advisory lock, and each runs in a transaction. Add a new migration instead of editing an applied one. Set up database backups and put global/IP request limits at your deployment's ingress: the included email-based auth limits do not stop distributed attempts using many different email addresses.

Email verification, password reset, image uploads, comments, and ratings are outside this initial API's scope.

## File-by-file reading guide

```text
src/app/api/          Next.js route handlers
src/lib/             Authentication, database access, validation, recipe queries
database/migrations/ Versioned PostgreSQL schema
scripts/             Migration runner and expired-data cleanup
tests/               Unit tests and real-database integration tests
```

Start with `src/app/api/recipes/route.ts`, then read `http.ts`, `auth.ts`, `validation.ts`, `recipes.ts`, and `db.ts` to follow a complete request.

| File | Responsibility |
| --- | --- |
| `src/app/route.ts` | Root JSON index of API endpoint locations. |
| `src/app/api/health/route.ts` | Uncached PostgreSQL readiness probe. |
| `src/app/api/auth/register/route.ts` | Parses registration and issues the first session cookie. |
| `src/app/api/auth/login/route.ts` | Exchanges credentials for a new session cookie. |
| `src/app/api/auth/logout/route.ts` | Revokes the current session and expires its cookie. |
| `src/app/api/auth/me/route.ts` | Returns the account identified by the session. |
| `src/app/api/recipes/route.ts` | Public search/listing and authenticated recipe creation. |
| `src/app/api/recipes/[id]/route.ts` | Public recipe detail and author-only PATCH/DELETE. |
| `src/app/api/recipes/[id]/favorite/route.ts` | Repeatable save/unsave operations for the current user. |
| `src/app/api/me/recipes/route.ts` | Adds the current user's author restriction to recipe search. |
| `src/app/api/me/favorites/route.ts` | Adds the current user's private saved-list restriction. |
| `src/lib/auth.ts` | Account creation, credential checking, cookies, session lookup/revocation, and per-email throttling. |
| `src/lib/password.ts` | Scrypt password hashing/verification and SHA-256 session-token fingerprints. |
| `src/lib/validation.ts` | Body/query validation, defaults, normalized fields, and PATCH rules. |
| `src/lib/http.ts` | Body limits, origin policy, JSON responses, and request/error wrapping. |
| `src/lib/errors.ts` | Client-safe error type and validation-error helper. |
| `src/lib/recipes.ts` | Parameterized recipe/favorite queries, search, pagination, and SQL ownership rules. |
| `src/lib/db.ts` | Lazy shared connection pool and transaction helper. |
| `database/migrations/001_initial.sql` | Initial tables, foreign keys, constraints, and indexes described above. |
| `database/migrations/002_recipe_public_ids.sql` | Adds stable numeric recipe IDs for client-facing routes. |
| `scripts/migrate.ts` | Loads environment settings, locks migration execution, and applies SQL with checksum tracking. |
| `scripts/cleanup.ts` | Manually removes expired database records without removing active sessions. |
| `tests/unit.test.ts` | Isolated validation, crypto, body-parser, origin, and error-contract checks. |
| `tests/integration.test.ts` | Ordered lifecycle against a real server/database, including ownership and cleanup. |
| `next.config.ts` | Backend response security headers and Next.js configuration. |
| `tsconfig.json` | Strict application type checking, bundler resolution, and the `@/` alias. |
| `tsconfig.test.json` | CommonJS test output for Node's built-in runner under `.test-dist/`. |
| `package.json` | npm commands, runtime requirement, and dependency declarations. |
| `package-lock.json` | Exact dependency resolution for reproducible installation; maintained by npm. |
| `next-env.d.ts` | Next.js-generated framework type references; recreated by Next.js. |
| `.env.example` | Safe environment template for local setup. |
| `.gitignore` | Excludes credentials, dependencies, build output, and test output from source control. |

Source JSDoc explains function inputs, results, errors, and side effects. Short inline comments explain business decisions or edge cases. `TODO:` marks follow-up work; `FIXME:` identifies a specific fragile behaviour without changing it in this documentation pass.

Strict JSON files (`package.json` and `package-lock.json`) cannot contain comments, so their explanations live here. Generated dependencies/build files and `next-env.d.ts` should not be hand-edited. Applied SQL migrations are intentionally left unchanged: their checksums include comments and whitespace, so edits could invalidate already-applied migrations. Schema updates belong in a new migration.

## Suggested refactors — not implemented

- Split the long `recipeInput()` validator into small ingredient, image, and field validators; rename `partial` to a clearer create/update mode and make null handling consistent.
- Extract the repeated environment-loading block from the two CLI scripts into one helper so configuration behaviour cannot drift.
- Give recipe database rows and API responses explicit shared types instead of relying on generic query rows; separate SQL field selection and filter construction from service functions as the API grows.

The comments also flag follow-up reliability work: preserve the original error if rollback fails, distinguish specific unique constraints during registration, version password-hash cost settings, and define the consistency expected from post-write recipe reads. These changes require a separate implementation pass.

Reference documentation: [Next.js installation](https://nextjs.org/docs/app/getting-started/installation), [PostgreSQL driver queries](https://node-postgres.com/features/queries), and [connection pooling](https://node-postgres.com/features/pooling).
