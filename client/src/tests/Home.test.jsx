import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Home from '../pages/Home.jsx'
import { mockApi, renderPage, page, recipes, curry, response } from './helpers.jsx'
it('loads API recipes for a guest', async () => {
  mockApi({ 'GET /api/recipes?page=1&limit=20': page(recipes) })
  renderPage(<Home />)
  expect(screen.getByRole('status')).toHaveTextContent('Checking your session…')
  expect(await screen.findAllByRole('heading', { level: 3 })).toHaveLength(5)
  expect(await screen.findByRole('button', { name: 'Create a free account' })).toBeInTheDocument()
})
it('uses debounced server search and renders the matches', async () => {
  mockApi({ 'GET /api/recipes?page=1&limit=20': page(recipes), 'GET /api/recipes?page=1&limit=20&q=CURRY': page([curry]) })
  renderPage(<Home />)
  await screen.findByText('Lamb Tagine')
  await userEvent.setup().type(screen.getByRole('searchbox'), 'CURRY')
  await waitFor(() => expect(screen.queryByText('Lamb Tagine')).not.toBeInTheDocument())
  expect(await screen.findByRole('heading', { name: 'Chickpea Curry' })).toBeInTheDocument()
  expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(1)
})
it('shows an empty search result', async () => {
  mockApi({ 'GET /api/recipes?page=1&limit=20': page(recipes), 'GET /api/recipes?page=1&limit=20&q=pizza': page([]) })
  renderPage(<Home />)
  await userEvent.setup().type(screen.getByRole('searchbox'), 'pizza')
  expect(await screen.findByText('No recipes match "pizza".')).toBeInTheDocument()
  expect(screen.queryAllByRole('heading', { level: 3 })).toHaveLength(0)
})
it('shows API failures', async () => {
  mockApi({ 'GET /api/recipes?page=1&limit=20': () => response({ error: { message: 'Service unavailable.' } }, 503) })
  renderPage(<Home />)
  expect(await screen.findByRole('alert')).toHaveTextContent('Service unavailable.')
})
