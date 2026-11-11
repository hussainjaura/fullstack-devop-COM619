// tests for the "Make your own recipe" page, the CreateRecipe.jsx file:
// same idea as the Home tests, use the page like a user would and check what appears:

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
// the page uses useNavigate for Cancel and Save, so it needs a router:
import { MemoryRouter } from 'react-router-dom'
import CreateRecipe from '../pages/CreateRecipe.jsx'

function renderCreateRecipe() {
  render(
    <MemoryRouter>
      <CreateRecipe />
    </MemoryRouter>
  )
}

describe('Create recipe page', () => {
  it('renders the form sections and buttons', () => {
    // ARRANGE
    renderCreateRecipe()

    // ASSERT: every card heading is there:
    expect(screen.getByRole('heading', { name: 'Basics' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Photos' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Ingredients' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Steps' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Who can see this?' })).toBeInTheDocument()
    // ...and the save button:
    expect(screen.getByRole('button', { name: 'Save recipe' })).toBeInTheDocument()
  })

  it('adds a new ingredient row', async () => {
    // ARRANGE
    const user = userEvent.setup()
    renderCreateRecipe()

    // the page starts with one empty ingredient row:
    expect(screen.getAllByPlaceholderText('Ingredient')).toHaveLength(1)

    // ACT
    await user.click(screen.getByRole('button', { name: 'Add ingredient' }))

    // ASSERT: now there are two rows:
    expect(screen.getAllByPlaceholderText('Ingredient')).toHaveLength(2)
  })

  // the x button next to a row should take that row away:
  it('removes an ingredient row', async () => {
    const user = userEvent.setup()
    renderCreateRecipe()
    await user.click(screen.getByRole('button', { name: 'Remove ingredient 1' }))
    expect(screen.queryAllByPlaceholderText('Ingredient')).toHaveLength(0)
  })

  it('shows an error when saving without a title, ingredient and step', async () => {
    // ARRANGE
    const user = userEvent.setup()
    renderCreateRecipe()

    // ACT: only fill in the title, then try to save:
    await user.type(screen.getByLabelText('Title'), 'Test Tacos')
    await user.click(screen.getByRole('button', { name: 'Save recipe' }))

    // ASSERT: the error message shows because there are no ingredients or steps:
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Please add a title, at least one ingredient and at least one step.'
    )
  })
})
