// tests for the recipe page after making it look like the figma design;
// the page reads the id from the url and then gets the recipe from the api (faked with mockApi):

import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Routes, Route } from 'react-router-dom'
import RecipeDetail from '../pages/RecipeDetail.jsx'
import { mockApi, renderPage, curry, response } from './helpers.jsx'

// a pasta that serves 2 and starts with 200 g spaghetti so the stepper has easy numbers:
const pasta = {
  ...curry, id: 1, title: 'Basil Pesto Pasta', servings: 2,
  ingredients: [
    { name: 'spaghetti', quantity: '200', unit: 'g' },
    { name: 'pesto', quantity: '2', unit: 'tbsp' },
    { name: 'Olive oil', quantity: '', unit: '' },
  ],
}

// same route as in App.jsx so useParams gets the id;
function renderRecipe(id = 4) {
  mockApi({
    'GET /api/recipes/4': { data: curry },
    'GET /api/recipes/1': { data: pasta },
    'GET /api/recipes/999': () => response({ error: { message: 'Recipe not found.' } }, 404),
  })
  renderPage(<Routes><Route path="/recipes/:id" element={<RecipeDetail />} /></Routes>, ['/recipes/' + id])
}

describe('Recipe detail page', () => {
  it('shows the title and the author', async () => {
    renderRecipe(4)

    expect(await screen.findByRole('heading', { level: 1, name: 'Chickpea Curry' })).toBeInTheDocument()
    expect(screen.getByText('by Ravi')).toBeInTheDocument()
  })

  it('shows time serves and difficulty in the stat boxes', async () => {
    renderRecipe(4)
    await screen.findByRole('heading', { level: 1 })

    // each box is a dt and dd pair so check the value next to each label;
    expect(screen.getByText('Total time').nextSibling).toHaveTextContent('35 mins')
    expect(screen.getByText('Serves').nextSibling).toHaveTextContent('4')
    expect(screen.getByText('Difficulty').nextSibling).toHaveTextContent('Easy')
  })

  it('numbers every method step', async () => {
    renderRecipe(4)
    await screen.findByRole('heading', { level: 1 })

    // the chickpea curry has 4 steps so there should be 4 cards in the method list;
    const method = screen.getAllByRole('list')[1]
    expect(within(method).getAllByRole('listitem')).toHaveLength(4)
    expect(within(method).getByText('4')).toBeInTheDocument()
    expect(within(method).getByText('Top with coriander.')).toBeInTheDocument()
  })

  // the api sends quantity, unit and name separately:
  it('shows the ingredient amount and name from the api', async () => {
    renderRecipe(4)
    await screen.findByRole('heading', { level: 1 })

    expect(screen.getByText('2 tins')).toBeInTheDocument()
    expect(screen.getByText('chickpeas')).toBeInTheDocument()
  })

  it('scales the ingredient amounts with the servings stepper', async () => {
    const user = userEvent.setup()
    renderRecipe(1)

    expect(await screen.findByText('2 servings')).toBeInTheDocument()
    expect(screen.getByText('200 g')).toBeInTheDocument()

    // going up to 3 servings makes everything one and a half times bigger;
    await user.click(screen.getByRole('button', { name: 'More servings' }))
    expect(screen.getByText('3 servings')).toBeInTheDocument()
    expect(screen.getByText('300 g')).toBeInTheDocument()
    expect(screen.getByText('3 tbsp')).toBeInTheDocument()
    // things without a number like olive oil stay the same;
    expect(screen.getByText('Olive oil')).toBeInTheDocument()
  })

  it('does not let the servings go below 1', async () => {
    const user = userEvent.setup()
    renderRecipe(1)

    await user.click(await screen.findByRole('button', { name: 'Fewer servings' }))
    expect(screen.getByText('1 serving')).toBeInTheDocument()
    expect(screen.getByText('100 g')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Fewer servings' })).toBeDisabled()
  })

  it('asks guests to log in to save', async () => {
    renderRecipe(4)

    expect(await screen.findByRole('link', { name: 'Log in to save this recipe' })).toHaveAttribute('href', '/login')
  })

  it('shows a message for a recipe that does not exist', async () => {
    renderRecipe(999)

    expect(await screen.findByRole('alert')).toHaveTextContent('Recipe not found.')
  })
  // fractions used to come out wrong like 0.5/2 cup so they stay as fractions now:
  it('scales fractions and leaves amounts alone at the starting servings', async () => {
    const user = userEvent.setup()
    mockApi({ 'GET /api/recipes/3': { data: { ...pasta, id: 3, ingredients: [
      { name: 'flour', quantity: '1 1/2', unit: 'cups' },
      { name: 'milk', quantity: '1/2', unit: 'cup' },
      { name: 'salt', quantity: '0.25', unit: 'tsp' },
    ] } } })
    renderPage(<Routes><Route path="/recipes/:id" element={<RecipeDetail />} /></Routes>, ['/recipes/3'])

    expect(await screen.findByText('0.25 tsp')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'More servings' }))
    await user.click(screen.getByRole('button', { name: 'More servings' }))
    expect(screen.getByText('3 cups')).toBeInTheDocument()
    expect(screen.getByText('1 cup')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Fewer servings' }))
    await user.click(screen.getByRole('button', { name: 'Fewer servings' }))
    await user.click(screen.getByRole('button', { name: 'Fewer servings' }))
    expect(screen.getByText('1/4 cup')).toBeInTheDocument()
  })
})
