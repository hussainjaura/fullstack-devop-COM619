import { test, expect } from '@playwright/test'

test('home searches backend recipes and opens their full details', async ({ page, request, baseURL }) => {
  const backend = process.env.E2E_API_URL || 'http://localhost:3000'
  const headers = { Origin: baseURL }
  const email = `fetch-${Date.now()}@example.com`
  const account = await request.post(`${backend}/api/auth/register`, {
    headers, data: { username: 'Fetch Cook', email, password: 'fetch-test-passphrase' },
  })
  expect(account.status()).toBe(201)
  const title = `Coriander soup ${Date.now()}`
  const created = await request.post(`${backend}/api/recipes`, {
    headers, data: { title, ingredients: [{ name: 'Coriander', quantity: '1', unit: 'bunch' }],
      instructions: ['Chop the coriander.', 'Simmer for ten minutes.'], prepMinutes: 5, cookMinutes: 10,
      servings: 2, difficulty: 'easy' },
  })
  expect(created.status()).toBe(201)
  const recipe = (await created.json()).data
  try {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: title })).toBeVisible()
    const search = page.getByRole('searchbox')
    const filtered = page.waitForResponse(response => response.url().includes('/api/recipes?') && new URL(response.url()).searchParams.get('q') === 'coriander')
    await search.fill('coriander')
    await filtered
    await page.getByRole('link').filter({ has: page.getByRole('heading', { name: title }) }).click()
    await expect(page.getByText('Chop the coriander.', { exact: true })).toBeVisible()
    await expect(page.getByText('1 bunch Coriander', { exact: true })).toBeVisible()
    await page.getByRole('link', { name: 'Recipes', exact: true }).click()
    await search.fill(`no-match-${Date.now()}`)
    await expect(page.getByText(/No recipes match/)).toBeVisible()
    await page.goto(`/recipes/${recipe.id}`)
    await page.getByRole('link', { name: 'Log in to save this recipe' }).click()
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password').fill('fetch-test-passphrase')
    await page.getByRole('button', { name: 'Log in', exact: true }).click()
    await page.getByRole('button', { name: 'Add to favourites', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Remove from favourites', exact: true })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('button', { name: 'Remove from favourites', exact: true })).toBeVisible()
    await page.getByRole('link', { name: 'Profile', exact: true }).click()
    await expect(page.getByRole('region', { name: 'Saved recipes' }).getByRole('heading', { name: title })).toBeVisible()
    await expect(page.getByRole('region', { name: 'My recipes' }).getByRole('heading', { name: title })).toBeVisible()
    await page.goto(`/recipes/${recipe.id}`)
    await page.getByRole('button', { name: 'Remove from favourites', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Add to favourites', exact: true })).toBeVisible()
    await page.getByRole('link', { name: 'Profile', exact: true }).click()
    await expect(page.getByRole('region', { name: 'Saved recipes' }).getByText('No recipes yet.')).toBeVisible()
  } finally {
    await request.delete(`${backend}/api/recipes/${recipe.id}`, { headers })
  }
})

test('account fetches persist sessions, populate profile and recover from revoked sessions', async ({ page }) => {
  const email = `account-${Date.now()}@example.com`
  await page.goto('/signup')
  await page.getByLabel('Username').fill('Account Cook')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('fetch-test-passphrase')
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'My profile' })).toBeVisible()
  await expect(page.getByText('Welcome, Account Cook.')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible()
  await page.getByRole('button', { name: 'Log out' }).click()
  await expect(page.getByRole('heading', { name: 'Log in', exact: true })).toBeVisible()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('incorrect-password')
  await page.getByRole('button', { name: 'Log in', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Email or password is incorrect')
  await page.getByLabel('Password').fill('fetch-test-passphrase')
  await page.getByRole('button', { name: 'Log in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'My profile' })).toBeVisible()
  await page.getByRole('link', { name: 'Recipes', exact: true }).click()
  await page.evaluate(() => fetch('/api/auth/logout', { method: 'POST' }))
  await page.getByRole('link', { name: 'Profile', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Log in', exact: true })).toBeVisible()
})

test('missing recipes and network errors have visible feedback', async ({ page }) => {
  await page.goto('/recipes/9223372036854775807')
  await expect(page.getByRole('alert')).toContainText('Recipe not found')
  await page.route('**/api/recipes?*', route => route.abort())
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('Unable to reach')
})

test('backend pagination resets when the search changes', async ({ page, request, baseURL }) => {
  const backend = process.env.E2E_API_URL || 'http://localhost:3000'
  const headers = { Origin: baseURL }
  const marker = `pagecheck${Date.now()}`
  const account = await request.post(`${backend}/api/auth/register`, {
    headers, data: { username: 'Paging Cook', email: `${marker}@example.com`, password: 'fetch-test-passphrase' },
  })
  expect(account.status()).toBe(201)
  const ids = []
  try {
    for (let index = 0; index < 21; index++) {
      const response = await request.post(`${backend}/api/recipes`, {
        headers, data: { title: `${marker} ${index === 0 ? 'unique' : index}`, ingredients: [{ name: 'Water', quantity: '1', unit: 'cup' }],
          instructions: ['Boil water.'], prepMinutes: 0, cookMinutes: 1, servings: 1, difficulty: 'easy' },
      })
      expect(response.status()).toBe(201)
      ids.push((await response.json()).data.id)
    }
    await page.goto('/')
    await page.getByRole('searchbox').fill(marker)
    await expect(page.getByText('Page 1 of 2', { exact: true })).toBeVisible()
    await expect(page.locator('.recipe-card')).toHaveCount(20)
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await expect(page.getByText('Page 2 of 2', { exact: true })).toBeVisible()
    await expect(page.locator('.recipe-card')).toHaveCount(1)
    await page.getByRole('searchbox').fill(`${marker} unique`)
    await expect(page.getByRole('heading', { name: `${marker} unique`, exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Next', exact: true })).toHaveCount(0)
  } finally {
    for (const id of ids) await request.delete(`${backend}/api/recipes/${id}`, { headers })
  }
})
