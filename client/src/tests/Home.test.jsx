// tests for the Home page the home.jsx file but mainly the search bar.
// these test how a USER uses the page, render it, type into it, check what appears:

import { render, screen } from '@testing-library/react'
// userEvent simulates a real person typing or clicking key by key, like a real keyboard:
import userEvent from '@testing-library/user-event'
// Home shows RecipeCards, which contain <Link>s, so it needs a router too:
import { MemoryRouter } from 'react-router-dom'
import Home from '../pages/Home.jsx'

// Helper function so we don't repeat the same render code in every test:
// If the team adds/removes recipes there, the numbers below need updating:
function renderHome() {
  render(
    <MemoryRouter>
      <Home />
    </MemoryRouter>
  )
}

describe('Home page search', () => {
  it('shows all 6 recipes before searching', () => {
    // ARRANGE: load the page:
    renderHome()

    // ASSERT: every recipe card is a link, so 6 links = 6 recipe cards shown:
    expect(screen.getAllByRole('link')).toHaveLength(6)
  })

  // "async" because typing takes time so we "await" it to finish before checking results:
  //   as await is a good 
  it('filters recipes by title, ignoring upper/lower case', async () => {
    // ARRANGE: create a fake user, then load the page
    const user = userEvent.setup()
    renderHome()

    // ACT: find the search box by its placeholder text and type into it, type in CAPITALS on purpose: the recipe is called "Chickpea Curry",
    // so this proves the search ignores case. If someone removes .toLowerCase():
    // from Home.jsx, this test fails:
    await user.type(screen.getByPlaceholderText('Search recipes...'), 'CURRY')

    // ASSERT: the matching recipe is shown...
    expect(screen.getByText('Chickpea Curry')).toBeInTheDocument()
    // ...a non-matching recipe is gone.
    // queryBy not getBy because getBy FAILS if nothing is found, while queryBy just returns null which is what we want to check here:
    expect(screen.queryByText('Lamb Tagine')).not.toBeInTheDocument()
    // ...and exactly one card is left:
    expect(screen.getAllByRole('link')).toHaveLength(1)
  })

  it('shows a message when nothing matches', async () => {
    // ARRANGE
    const user = userEvent.setup()
    renderHome()

    // ACT: search for something that isn't in the recipe list:
    await user.type(screen.getByPlaceholderText('Search recipes...'), 'pizza')

    // ASSERT: the no results message appears with the search word in it...
    expect(screen.getByText('No recipes match "pizza".')).toBeInTheDocument()
    // ...and no recipe cards are shown:
    // queryAllBy returns an empty list instead of failing when there are 0 matches:
    expect(screen.queryAllByRole('link')).toHaveLength(0)
  })
})
