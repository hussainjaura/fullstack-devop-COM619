// tests for the recipe page after making it look like the figma design;
// the page reads the id from the url so the router gets a starting url;

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import RecipeDetail from '../pages/RecipeDetail.jsx'

// same route as in App.jsx so useParams gets the id;
function renderRecipe(id) {
  render(
    <MemoryRouter initialEntries={[`/recipes/${id}`]}>
      <Routes>
        <Route path="/recipes/:id" element={<RecipeDetail />} />
      </Routes>
    </MemoryRouter>
  )
}

describe('Recipe detail page', () => {
  it('shows the title and the author', () => {
    renderRecipe(4)

    expect(screen.getByRole('heading', { level: 1, name: 'Chickpea Curry' })).toBeInTheDocument()
    expect(screen.getByText('by Ravi')).toBeInTheDocument()
  })

  it('shows time serves and difficulty in the stat boxes', () => {
    renderRecipe(4)

    // each box is a dt and dd pair so check the value next to each label;
    expect(screen.getByText('Total time').nextSibling).toHaveTextContent('35 mins')
    expect(screen.getByText('Serves').nextSibling).toHaveTextContent('4')
    expect(screen.getByText('Difficulty').nextSibling).toHaveTextContent('Easy')
  })

  it('numbers every method step', () => {
    renderRecipe(4)

    // the chickpea curry has 4 steps so there should be 4 cards in the method list;
    const method = screen.getAllByRole('list')[1]
    expect(within(method).getAllByRole('listitem')).toHaveLength(4)
    expect(within(method).getByText('4')).toBeInTheDocument()
  })

  // the basil pesto pasta serves 2 and starts with 200g spaghetti;
  it('scales the ingredient amounts with the servings stepper', async () => {
    const user = userEvent.setup()
    renderRecipe(1)

    expect(screen.getByText('2 servings')).toBeInTheDocument()
    expect(screen.getByText('200g')).toBeInTheDocument()

    // going up to 3 servings makes everything one and a half times bigger;
    await user.click(screen.getByRole('button', { name: 'More servings' }))
    expect(screen.getByText('3 servings')).toBeInTheDocument()
    expect(screen.getByText('300g')).toBeInTheDocument()
    expect(screen.getByText('3 tbsp')).toBeInTheDocument()
    // things without a number like olive oil stay the same;
    expect(screen.getByText('Olive oil')).toBeInTheDocument()
  })

  it('does not let the servings go below 1', async () => {
    const user = userEvent.setup()
    renderRecipe(1)

    await user.click(screen.getByRole('button', { name: 'Fewer servings' }))
    expect(screen.getByText('1 serving')).toBeInTheDocument()
    expect(screen.getByText('100g')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Fewer servings' })).toBeDisabled()
  })

  it('shows a message for a recipe that does not exist', () => {
    renderRecipe(999)

    expect(screen.getByText('Recipe not found.')).toBeInTheDocument()
  })
})
