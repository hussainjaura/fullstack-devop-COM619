import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import RecipeCard from '../components/RecipeCard.jsx'
import { AuthContext } from '../lib/auth.js'
import { forgetFavouriteIds } from '../lib/api.js'
import { cook, mockApi, page, response } from './helpers.jsx'

// Fake recipe used only in these tests:
// We don't use data/recipes.js here, so these tests won't break:
// when the real recipe data changes (or comes from the API later):
const recipe = { id: 7, title: 'Test Tacos', time: 15, difficulty: 'Easy', author: 'Hussain' }

// describe() groups related tests together under one name:
describe('RecipeCard', () => {
  // it() is ONE test. Read it as a sentence: "RecipeCard shows the recipe title...":
  it('shows the recipe title, time, difficulty and author', () => {
    // ARRANGE: put the component on the page, wrapped in the fake router:
    render(
      <MemoryRouter>
        <AuthContext.Provider value={{ user: null, loading: false }}>
          <RecipeCard recipe={recipe} />
        </AuthContext.Provider>
      </MemoryRouter>
    )

    // ASSERT: check everything the user should see is there:
    // getByRole('heading') finds the <h3> searching by role is how
    // screen readers see the page, so it also nudges us towards accessible HTML:
    expect(screen.getByRole('heading', { name: 'Test Tacos' })).toBeInTheDocument()
    // Must match the text exactly as RecipeCard builds it: "{time} mins · {difficulty}":
    expect(screen.getByText('15 mins · Easy')).toBeInTheDocument()
    expect(screen.getByText('by Hussain')).toBeInTheDocument()
  })

  it('links to the recipe detail page', () => {
    // ARRANGE: this is same as above each test starts with a fresh, clean page:
    render(
      <MemoryRouter>
        <AuthContext.Provider value={{ user: null, loading: false }}>
          <RecipeCard recipe={recipe} />
        </AuthContext.Provider>
      </MemoryRouter>
    )

    // ASSERT: the whole card is a link, and it must point to /recipes/<id> If someone breaks the URL format, clicking a card would go to the wrong page
    // this test catches that before it reaches main:
    expect(screen.getByRole('link')).toHaveAttribute('href', '/recipes/7')
  })

  it('adds the recipe to favourites when the favourite button is clicked', async () => {
    // start with an empty favourites list and let the PUT go through:
    forgetFavouriteIds()
    const fetchMock = mockApi({
      'GET /api/me/favorites?limit=100&page=1': page([]),
      'PUT /api/recipes/7/favorite': () => response(null, 204),
    })
    render(
      <MemoryRouter>
        <AuthContext.Provider value={{ user: cook, loading: false }}>
          <RecipeCard recipe={recipe} />
        </AuthContext.Provider>
      </MemoryRouter>
    )

    const button = await screen.findByRole('button', { name: 'Favourite Test Tacos' })
    await waitFor(() => expect(button).toBeEnabled())
    await userEvent.setup().click(button)

    // the button turns on and the api was told to save it, so it shows on the profile page:
    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'true'))
    expect(fetchMock).toHaveBeenCalledWith('/api/recipes/7/favorite', expect.objectContaining({ method: 'PUT' }))
  })
})
