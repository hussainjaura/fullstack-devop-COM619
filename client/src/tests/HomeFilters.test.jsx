import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Home from '../pages/Home.jsx'
import { mockApi, renderPage, page, recipes, curry, pasta, risotto, cake, tagine } from './helpers.jsx'

async function start(routes = {}) {
  mockApi({ 'GET /api/recipes?page=1&limit=20': page(recipes, 2), ...routes })
  renderPage(<Home />)
  await screen.findByRole('heading', { name: 'Chickpea Curry' })
  return userEvent.setup()
}
const titles = () => screen.getAllByRole('heading', { level: 3 }).map(h => h.textContent)
it('starts with All selected', async () => {
  await start()
  expect(screen.getByRole('button', { name: 'All', pressed: true })).toBeInTheDocument()
})
it.each([
  ['Curries', 'tag=curries', [curry], ['Chickpea Curry']],
  ['Vegetarian', 'tag=vegetarian', [pasta, risotto], ['Basil Pesto Pasta', 'Saffron Risotto']],
  ['Baking', 'tag=baking', [cake], ['Lemon Drizzle Cake']],
  ['Under 30 min', 'maxTime=30', [pasta], ['Basil Pesto Pasta']],
])('requests and displays the %s filter', async (label, query, data, expected) => {
  const user = await start({ ['GET /api/recipes?page=1&limit=20&' + query]: page(data) })
  await user.click(screen.getByRole('button', { name: label }))
  await waitFor(() => expect(titles()).toEqual(expected))
  expect(screen.getByRole('button', { name: label, pressed: true })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'All' }))
  await screen.findByRole('heading', { name: 'Lamb Tagine' })
  expect(titles()).toHaveLength(5)
})
it('combines search and filters', async () => {
  const user = await start({
    'GET /api/recipes?page=1&limit=20&tag=vegetarian': page([pasta, risotto]),
    'GET /api/recipes?page=1&limit=20&q=saffron&tag=vegetarian': page([risotto]),
  })
  await user.click(screen.getByRole('button', { name: 'Vegetarian' }))
  await user.type(screen.getByRole('searchbox'), 'saffron')
  await waitFor(() => expect(titles()).toEqual(['Saffron Risotto']))
})
it('shows a category-specific empty state', async () => {
  const user = await start({ 'GET /api/recipes?page=1&limit=20&tag=breakfast': page([]) })
  await user.click(screen.getByRole('button', { name: 'Breakfast' }))
  expect(await screen.findByText('No breakfast recipes yet.')).toBeInTheDocument()
})
it('resets pagination on sorting and preserves sort on subsequent pages', async () => {
  const user = await start({
    'GET /api/recipes?page=2&limit=20': page([tagine], 2),
    'GET /api/recipes?page=1&limit=20&sort=quickest': page([pasta, curry], 2),
    'GET /api/recipes?page=2&limit=20&sort=quickest': page([risotto, tagine], 2),
  })
  await user.click(screen.getByRole('button', { name: 'Next' }))
  await screen.findByText('Page 2 of 2')
  await user.selectOptions(screen.getByLabelText('Sort by'), 'quickest')
  await screen.findByText('Page 1 of 2')
  expect(titles()).toEqual(['Basil Pesto Pasta', 'Chickpea Curry'])
  await user.click(screen.getByRole('button', { name: 'Next' }))
  await screen.findByText('Page 2 of 2')
  expect(titles()).toEqual(['Saffron Risotto', 'Lamb Tagine'])
  await user.selectOptions(screen.getByLabelText('Sort by'), 'newest')
  await screen.findByText('Page 1 of 2')
  expect(titles()[0]).toBe('Lamb Tagine')
})
