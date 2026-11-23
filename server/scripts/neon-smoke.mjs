// Run against a disposable Neon branch and a server using that same database.
// node --env-file=.env.neon-verification scripts/neon-smoke.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';

const base = process.env.TEST_BASE_URL || 'http://localhost:3199';
const email = `neon-smoke-${randomUUID()}@example.com`;
const password = 'neon-smoke-test-passphrase';
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
let cookie;
/**
 * @param {string} path - API path relative to the configured disposable server.
 * @param {string} method - HTTP method.
 * @param {unknown} body - Optional JSON payload.
 * @returns {Promise<Response>} Network response; mutations may persist test records.
 */
async function request(path, method = 'GET', body) {
  return fetch(new URL(path, base), {
    method,
    headers: { Origin: new URL(base).origin, 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
}
/**
 * @param {string} path - API path to exercise.
 * @param {string} method - HTTP method.
 * @param {unknown} body - Optional JSON payload.
 * @param {number} status - Expected HTTP status.
 * @returns {Promise<Response>} Checked response; sends a request and logs success.
 * @throws If the request fails or its status differs.
 */
async function expect(path, method, body, status) {
  const response = await request(path, method, body);
  assert.equal(response.status, status, `${method} ${path}: expected ${status}, got ${response.status}`);
  console.log(`PASS ${method} ${path}: ${status}`);
  return response;
}
try {
  await expect('/api/health', 'GET', undefined, 200);
  const registration = await expect('/api/auth/register', 'POST', { username: 'Neon smoke', email, password }, 201);
  cookie = registration.headers.get('set-cookie').split(';')[0];
  const user = (await registration.json()).data;
  assert.equal((await pool.query('SELECT id FROM users WHERE id = $1', [user.id])).rowCount, 1);
  console.log('PASS registered user persisted in the configured Neon database');
  await expect('/api/auth/me', 'GET', undefined, 200);
  const created = await expect('/api/recipes', 'POST', {
    title: 'Neon verification soup', ingredients: [{ name: 'Lentils', quantity: '1', unit: 'cup' }],
    instructions: ['Cook lentils.'], prepMinutes: 10, cookMinutes: 20,
    servings: 2, difficulty: 'easy', tags: ['verification']
  }, 201);
  const recipe = (await created.json()).data;
  const path = `/api/recipes/${recipe.id}`;
  await expect(path, 'GET', undefined, 200);
  await expect(path, 'PATCH', { title: 'Updated Neon verification soup' }, 200);
  const read = await expect(path, 'GET', undefined, 200);
  assert.equal((await read.json()).data.title, 'Updated Neon verification soup');
  await expect(`${path}/favorite`, 'PUT', undefined, 204);
  const saved = await expect('/api/me/favorites', 'GET', undefined, 200);
  assert.ok((await saved.json()).data.some(item => item.id === recipe.id));
  await expect(`${path}/favorite`, 'DELETE', undefined, 204);
  await expect(path, 'DELETE', undefined, 204);
  await expect(path, 'GET', undefined, 404);
  await expect('/api/auth/logout', 'POST', undefined, 204);
  await expect('/api/auth/me', 'GET', undefined, 401);
  await expect('/api/auth/login', 'POST', { email, password }, 200);
  console.log('PASS Neon API lifecycle: authentication, persistence, recipe CRUD, favorites and logout');
} finally {
  await pool.query('DELETE FROM users WHERE email = $1', [email]);
  await pool.end();
  console.log('Removed this smoke test account and its dependent records.');
}
