// tests for the filter chips and the sort box on the home page;
// same idea as the search tests click like a user and check which cards show;

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import Home from '../pages/Home.jsx'

function renderHome() {
  render(
    <MemoryRouter>
      <Home />
    </MemoryRouter>
  )
}

// the card titles are h3 headings so this gets them in the order they show;
function cardTitles() {
  return screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
}

describe('Home page filters and sort', () => {
  it('starts with the All chip turned on', () => {
    renderHome()

    expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('only shows curries when the Curries chip is clicked', async () => {
    const user = userEvent.setup()
    renderHome()

    await user.click(screen.getByRole('button', { name: 'Curries' }))

    expect(cardTitles()).toEqual(['Chickpea Curry'])
  })

  it('uses the minutes for the Under 30 min chip', async () => {
    const user = userEvent.setup()
    renderHome()

    await user.click(screen.getByRole('button', { name: 'Under 30 min' }))

    expect(cardTitles()).toEqual(['Basil Pesto Pasta'])
  })

  it('works with the search box at the same time', async () => {
    const user = userEvent.setup()
    renderHome()

    // risotto is vegetarian but the fish pie is not so only one should be left:
    await user.click(screen.getByRole('button', { name: 'Vegetarian' }))
    await user.type(screen.getByPlaceholderText('Search recipes...'), 'saffron')

    expect(cardTitles()).toEqual(['Saffron Risotto'])
  })

  it('shows a message when a chip has no recipes', async () => {
    const user = userEvent.setup()
    renderHome()

    // none of the placeholder recipes are breakfast yet;
    await user.click(screen.getByRole('button', { name: 'Breakfast' }))

    expect(screen.getByText('No breakfast recipes yet.')).toBeInTheDocument()
  })

  it('puts the quickest recipe first when sorting by quickest', async () => {
    const user = userEvent.setup()
    renderHome()

    await user.selectOptions(screen.getByLabelText('Sort by'), 'quickest')

    const titles = cardTitles()
    expect(titles[0]).toBe('Basil Pesto Pasta')
    expect(titles[titles.length - 1]).toBe('Lamb Tagine')
  })
})
