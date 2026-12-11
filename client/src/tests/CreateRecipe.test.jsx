// tests for the "Make your own recipe" page, the CreateRecipe.jsx file:
// same idea as the Home tests, use the page like a user would and check what appears:

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
// the page uses useNavigate for Cancel and Save, so it needs a router:
import { MemoryRouter } from 'react-router-dom'
import CreateRecipe from '../pages/CreateRecipe.jsx'
import { AuthContext } from '../lib/auth.js'

function renderCreateRecipe(auth = { user: { id: 'test-user', name: 'Test Cook' }, loading: false, error: null }) {
  render(
    <MemoryRouter>
      <AuthContext.Provider value={auth}>
        <CreateRecipe />
      </AuthContext.Provider>
    </MemoryRouter>
  )
}

describe('Create recipe page', () => {
  it('blocks guests even with a stale local-storage user', () => {
    localStorage.setItem('currentUser', JSON.stringify({ name: 'Old user' }))
    try {
      renderCreateRecipe({ user: null, loading: false, error: null })
      expect(screen.queryByRole('button', { name: 'Save recipe' })).not.toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Log in' })).toBeInTheDocument()
    } finally {
      localStorage.removeItem('currentUser')
    }
  })

  it('hides the form while the session is being checked', () => {
    renderCreateRecipe({ user: null, loading: true, error: null })
    expect(screen.queryByRole('button', { name: 'Save recipe' })).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Checking your session')
  })

  it('hides the form when checking the session fails', () => {
    renderCreateRecipe({ user: null, loading: false, error: 'Unable to check session.' })
    expect(screen.queryByRole('button', { name: 'Save recipe' })).not.toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Unable to check session.')
  })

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
