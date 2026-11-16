import { screen, within } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import RecipeDetail from '../pages/RecipeDetail.jsx'
import { mockApi, renderPage, curry, response } from './helpers.jsx'

function renderRecipe(id = 4) {
  mockApi({
    'GET /api/recipes/4': { data: curry },
    'GET /api/recipes/999': () => response({ error: { message: 'Recipe not found.' } }, 404),
  })
  renderPage(<Routes><Route path="/recipes/:id" element={<RecipeDetail />} /></Routes>, ['/recipes/' + id])
}
it('shows API title, author, time, servings and difficulty', async () => {
  renderRecipe()
  expect(await screen.findByRole('heading', { level: 1, name: 'Chickpea Curry' })).toBeInTheDocument()
  expect(screen.getByText('by Ravi')).toBeInTheDocument()
  expect(screen.getByText('Total time').nextSibling).toHaveTextContent('35 mins')
  expect(screen.getByText('Serves').nextSibling).toHaveTextContent('4')
  expect(screen.getByText('Difficulty').nextSibling).toHaveTextContent('Easy')
})
it('renders structured ingredients and numbered API instructions', async () => {
  renderRecipe()
  await screen.findByRole('heading', { name: 'Chickpea Curry' })
  expect(screen.getByText('chickpeas')).toBeInTheDocument()
  expect(screen.getByText('2 tins')).toBeInTheDocument()
  const method = screen.getAllByRole('list')[1]
  expect(within(method).getAllByRole('listitem')).toHaveLength(4)
  expect(within(method).getByText('4')).toBeInTheDocument()
  expect(within(method).getByText('Top with coriander.')).toBeInTheDocument()
})
it('shows a server not-found error', async () => {
  renderRecipe(999)
  expect(await screen.findByRole('alert')).toHaveTextContent('Recipe not found.')
})
it('asks guests to log in to save', async () => {
  renderRecipe()
  expect(await screen.findByRole('link', { name: 'Log in to save this recipe' })).toHaveAttribute('href', '/login')
})
