import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Routes, Route } from 'react-router-dom'
import RecipeDetail from '../pages/RecipeDetail.jsx'
import { formatTemperature } from '../data/preferences.js'
import { mockApi, renderPage, cook, curry, cake, page, response } from './helpers.jsx'

function renderRecipe(id) {
  renderPage(<Routes><Route path="/recipes/:id" element={<RecipeDetail />} /></Routes>, ['/recipes/' + id])
}
it('saves and unsaves through the authenticated API', async () => {
  const requests = mockApi({
    'GET /api/recipes/4': { data: curry },
    'GET /api/me/favorites?limit=100&page=1': page([]),
    'PUT /api/recipes/4/favorite': () => response(null, 204),
    'DELETE /api/recipes/4/favorite': () => response(null, 204),
  }, cook)
  renderRecipe(4)
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: 'Save recipe' }))
  await user.click(await screen.findByRole('button', { name: 'Unsave recipe' }))
  expect(await screen.findByRole('button', { name: 'Save recipe' })).toBeEnabled()
  expect(requests).toHaveBeenCalledWith('/api/recipes/4/favorite', expect.objectContaining({ method: 'PUT', credentials: 'same-origin' }))
  expect(requests).toHaveBeenCalledWith('/api/recipes/4/favorite', expect.objectContaining({ method: 'DELETE' }))
})
it('keeps the save state when the API rejects the change', async () => {
  mockApi({
    'GET /api/recipes/4': { data: curry },
    'GET /api/me/favorites?limit=100&page=1': page([]),
    'PUT /api/recipes/4/favorite': () => response({ error: { message: 'Save failed.' } }, 503),
  }, cook)
  renderRecipe(4)
  await userEvent.setup().click(await screen.findByRole('button', { name: 'Save recipe' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Save failed.')
  expect(screen.getByRole('button', { name: 'Save recipe' })).toBeEnabled()
})
it('leaves celsius alone by default', () => {
  expect(formatTemperature('Bake at 180C for 40 minutes.', 'C')).toBe('Bake at 180C for 40 minutes.')
})
it('converts fahrenheit rounded to the nearest five', () => {
  expect(formatTemperature('Bake at 180C for 40 minutes.', 'F')).toBe('Bake at 355F for 40 minutes.')
})
it('applies the oven preference to API instructions', async () => {
  localStorage.setItem('preferences', JSON.stringify({ oven: 'F' }))
  mockApi({ 'GET /api/recipes/5': { data: cake } })
  renderRecipe(5)
  expect(await screen.findByText('Bake at 355F for 40 minutes.')).toBeInTheDocument()
})
