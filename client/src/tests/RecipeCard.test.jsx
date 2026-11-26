import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import RecipeCard from '../components/RecipeCard.jsx'
import { AuthContext } from '../lib/auth.js'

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
})
