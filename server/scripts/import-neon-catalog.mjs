// Import the verified recipe-only Docker export. No users, sessions or favorites are copied.
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { spawnSync } from 'node:child_process';

const saved = parseEnv(readFileSync(new URL('../.env.local', import.meta.url), 'utf8'));
if (!saved.DATABASE_URL_UNPOOLED) throw new Error('Missing DATABASE_URL_UNPOOLED in server/.env.local.');
const target = new URL(saved.DATABASE_URL_UNPOOLED);
if (!target.hostname.endsWith('.neon.tech') || target.hostname.includes('-pooler')) {
  throw new Error('Expected a direct Neon database connection.');
}
const columns = 'id,author_id,title,description,ingredients,instructions,prep_minutes,cook_minutes,servings,difficulty,tags,image_url,created_at,updated_at,public_id,source_dataset,source_recipe_id,source_author_id,source_author_name,source_published_at,source_category,source_rating,source_review_count,source_yield,source_data';
const sql = `
BEGIN;
SET LOCAL statement_timeout = 0;
SET LOCAL lock_timeout = '15s';
LOCK TABLE public.recipes IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.recipes) THEN
    RAISE EXCEPTION 'Destination is not empty; import cancelled to avoid duplicates.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.users
    WHERE id = '00000000-0000-4000-8000-000000000619'
    AND password_hash = 'disabled:dataset-account') THEN
    RAISE EXCEPTION 'Expected disabled catalogue account is missing.';
  END IF;
END $$;
\\copy public.recipes (${columns}) FROM '/tmp/recipes-export.csv' WITH (FORMAT csv, HEADER true)
DO $$ BEGIN
  IF (SELECT count(*) FROM public.recipes) <> 83286 THEN
    RAISE EXCEPTION 'Recipe count does not match the verified export; rolling back.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.recipes
    WHERE author_id <> '00000000-0000-4000-8000-000000000619'
    OR source_dataset IS DISTINCT FROM 'food.com') THEN
    RAISE EXCEPTION 'Export contains unexpected authors or sources; rolling back.';
  END IF;
END $$;
SELECT setval(pg_get_serial_sequence('public.recipes', 'public_id'), max(public_id), true) FROM public.recipes;
COMMIT;
SELECT count(*) AS imported_recipes FROM public.recipes;
`;

const env = {
  ...process.env,
  PGHOST: target.hostname,
  PGPORT: target.port || '5432',
  PGUSER: decodeURIComponent(target.username),
  PGPASSWORD: decodeURIComponent(target.password),
  PGDATABASE: decodeURIComponent(target.pathname.slice(1)),
  PGSSLMODE: 'require',
  PGCONNECT_TIMEOUT: '30'
};
const flags = ['PGHOST', 'PGPORT', 'PGUSER', 'PGPASSWORD', 'PGDATABASE', 'PGSSLMODE', 'PGCONNECT_TIMEOUT']
  .flatMap(key => ['-e', key]);
console.log('Importing 83,286 catalogue recipes into Neon. This may take several minutes.');
console.log('Credentials are read privately from server/.env.local.');
const result = spawnSync('docker', [
  'exec', '-i', ...flags, 'solent-spoon-db', 'psql', '-X', '-v', 'ON_ERROR_STOP=1'
], { env, input: sql, encoding: 'utf8', maxBuffer: 1024 * 1024 });
if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);
if (result.error) console.error('Could not start Docker:', result.error.code);
process.exitCode = result.status ?? 1;
