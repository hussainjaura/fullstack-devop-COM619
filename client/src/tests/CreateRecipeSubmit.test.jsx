import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import CreateRecipe from '../pages/CreateRecipe.jsx'
import { api } from '../lib/api.js'
import { AuthContext } from '../lib/auth.js'

// the lab turns auth off in tests by faking a logged in session:
// we do the same thing by giving the page a fake auth context so someone is always logged in:
const auth = { user: { id: 'test-user', name: 'Hussain' }, loading: false, error: null }

// the page POSTs to the api now so we swap api for a mock, nothing hits the real server:
// it gives back id 99 so the page has something to navigate to:
vi.mock('../lib/api.js', () => ({
  api: vi.fn(async () => ({ data: { id: 99 } })),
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
    // the merged page splits the time into prep and cooking so type both:
    await user.type(screen.getByLabelText('Prep time (mins)'), '5')
    await user.type(screen.getByLabelText('Cooking time (mins)'), '20')
    await user.type(screen.getByLabelText('Serves'), '2')
    await user.selectOptions(screen.getByLabelText('Difficulty'), 'Medium')
    await user.selectOptions(screen.getByLabelText('Category'), 'Lunch')

    // one ingredient and one step is the least it needs:
    await user.type(screen.getByLabelText('Quantity 1'), '2')
    await user.type(screen.getByLabelText('Ingredient 1'), 'tortillas')
    await user.type(screen.getByLabelText('Step 1'), 'warm the tortillas')

    await user.click(screen.getByRole('button', { name: 'Save recipe' }))

    // using assert the important bit, it got called once with exactly what we typed:
    // it's in the shape the server wants now, numbers for time and serves and lowercase difficulty:
    expect(api).toHaveBeenCalledTimes(1)
    expect(api).toHaveBeenCalledWith('/recipes', { method: 'POST', body: {
      title: 'Test Tacos',
      visibility:'public',
      description: 'quick tacos for after uni',
      prepMinutes: 5,
      cookMinutes: 20,
      servings: 2,
      difficulty: 'medium',
      tags: ['lunch'],
      ingredients: [{ quantity: '2', unit: '', name: 'tortillas' }],
      instructions: ['warm the tortillas'],
    } })

    // and then it should go to the new recipe's page, findBy waits because saving is async now:
    expect(await screen.findByText('Recipe page')).toBeInTheDocument()
  })

  it('adds the private tag when private is picked', async () => {
    const user = userEvent.setup()
    renderCreateRecipe()

    // just the bits it needs to save plus vegetarian and private:
    await user.type(screen.getByLabelText('Title'), 'Secret Dhal')
    await user.type(screen.getByLabelText('Prep time (mins)'), '10')
    await user.type(screen.getByLabelText('Cooking time (mins)'), '30')
    await user.type(screen.getByLabelText('Serves'), '4')
    await user.click(screen.getByLabelText('Vegetarian'))
    await user.type(screen.getByLabelText('Quantity 1'), '200')
    await user.type(screen.getByLabelText('Ingredient 1'), 'lentils')
    await user.type(screen.getByLabelText('Step 1'), 'simmer the lentils')
    await user.click(screen.getByRole('radio', { name: /Private/ }))
    await user.click(screen.getByRole('button', { name: 'Save recipe' }))

    // the api hides anything tagged private from everyone except the person who made it:
    expect(api.mock.calls[0][1].body.tags).toEqual(['dinner', 'vegetarian', 'private'])
  })

  it('fills in your recipe on the edit page and saves it with PATCH', async () => {
    const user = userEvent.setup()
    // first call loads the recipe, the second one is the save:
    api.mockResolvedValueOnce({ data: {
      id: 7, title: 'Old Dhal', description: '', prepMinutes: 10, cookMinutes: 30, servings: 4, difficulty: 'Easy',
      tags: ['curries', 'vegetarian', 'private'], imageUrl: 'data:image/jpeg;base64,abc', authorDetails: { id: 'test-user' },
      ingredients: [{ quantity: '200', unit: 'g', name: 'lentils' }], instructions: ['simmer the lentils'],
    } })
    render(
      <MemoryRouter initialEntries={['/recipes/7/edit']}>
        <AuthContext.Provider value={auth}>
          <Routes>
            <Route path="/recipes/:id/edit" element={<CreateRecipe />} />
            <Route path="/recipes/:id" element={<p>Recipe page</p>} />
          </Routes>
        </AuthContext.Provider>
      </MemoryRouter>
    )

    // changing just the title should keep the photo and all the tags:
    const title = await screen.findByDisplayValue('Old Dhal')
    await user.clear(title)
    await user.type(title, 'Better Dhal')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    const [path, options] = api.mock.calls[1]
    expect(path).toBe('/recipes/7')
    expect(options.method).toBe('PATCH')
    expect(options.body.title).toBe('Better Dhal')
    expect(options.body.tags).toEqual(['curries', 'vegetarian', 'private'])
    expect(options.body.imageUrl).toBe('data:image/jpeg;base64,abc')
  })

  it('does not save anything if the form is not filled in', async () => {
    // ARRANGE
    const user = userEvent.setup()
    renderCreateRecipe()

    // ACT: press save straight away:
    await user.click(screen.getByRole('button', { name: 'Save recipe' }))

    // ASSERT: the error shows and the mock never got called so nothing would go to the api:
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(api).not.toHaveBeenCalled()
  })
})
