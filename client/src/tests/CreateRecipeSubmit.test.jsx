// week 9 lab task 3 (the RoomForm one) but with our create recipe form:
// fill in the form, press save and check what gets sent with toHaveBeenCalledWith:
// kept in its own file because vi.mock swaps the module for the whole file:

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import CreateRecipe from '../pages/CreateRecipe.jsx'
import { saveUserRecipe } from '../data/userRecipes.js'
import { AuthContext } from '../lib/auth.js'

// the lab turns auth off in tests by faking a logged in session:
// we do the same thing by giving the page a fake auth context so someone is always logged in:
const auth = { user: { id: 'test-user', name: 'Hussain' }, loading: false, error: null }

// saveUserRecipe is going to be the POST to the API later on:
// so we swap it for a mock, nothing goes in localStorage and we can see what it got called with:
// it gives back id 99 so the page has something to navigate to:
vi.mock('../data/userRecipes.js', () => ({
  saveUserRecipe: vi.fn((recipe) => ({ ...recipe, id: 99 })),
}))

function renderCreateRecipe() {
  render(
    <MemoryRouter initialEntries={['/recipes/new']}>
      <AuthContext.Provider value={auth}>
        <Routes>
          <Route path="/recipes/new" element={<CreateRecipe />} />
          {/* fake recipe page so we can check where it went after saving: */}
          <Route path="/recipes/:id" element={<p>Recipe page</p>} />
        </Routes>
      </AuthContext.Provider>
    </MemoryRouter>
  )
}

// mocks remember their calls between tests so wipe them every time:
beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
})

describe('Create recipe form', () => {
  it('sends the filled in recipe when you press save', async () => {
    // ARRANGE
    const user = userEvent.setup()
    renderCreateRecipe()

    // ACT: fill in the basics card:
    await user.type(screen.getByLabelText('Title'), 'Test Tacos')
    await user.type(screen.getByLabelText('Short description'), 'quick tacos for after uni')
    await user.type(screen.getByLabelText('Total time (mins)'), '20')
    await user.type(screen.getByLabelText('Serves'), '2')
    await user.selectOptions(screen.getByLabelText('Difficulty'), 'Medium')
    await user.selectOptions(screen.getByLabelText('Category'), 'Lunch')

    // one ingredient and one step is the least it needs:
    await user.type(screen.getByLabelText('Quantity 1'), '2')
    await user.type(screen.getByLabelText('Ingredient 1'), 'tortillas')
    await user.type(screen.getByLabelText('Step 1'), 'warm the tortillas')

    await user.click(screen.getByRole('button', { name: 'Save recipe' }))

    // ASSERT: the important bit, it got called once with exactly what we typed:
    // time and serves come out as numbers and the author is the fake logged in user:
    expect(saveUserRecipe).toHaveBeenCalledTimes(1)
    expect(saveUserRecipe).toHaveBeenCalledWith({
      title: 'Test Tacos',
      description: 'quick tacos for after uni',
      time: 20,
      serves: 2,
      difficulty: 'Medium',
      category: 'Lunch',
      visibility: 'public',
      author: 'Hussain',
      ingredients: ['2 tortillas'],
      steps: ['warm the tortillas'],
    })

    // and then it should go to the new recipe's page:
    expect(screen.getByText('Recipe page')).toBeInTheDocument()
  })

  it('does not save anything if the form is not filled in', async () => {
    // ARRANGE
    const user = userEvent.setup()
    renderCreateRecipe()

    // ACT: press save straight away:
    await user.click(screen.getByRole('button', { name: 'Save recipe' }))

    // ASSERT: the error shows and the mock never got called so nothing would go to the api:
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(saveUserRecipe).not.toHaveBeenCalled()
  })
})
