// tests for the search box in the header and the ?q= in the url;
// the header and home page are rendered together so searching from the header can be checked;

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import Header from '../components/Header.jsx'
import Home from '../pages/Home.jsx'

function renderApp(url = '/') {
  render(
    <MemoryRouter initialEntries={[url]}>
      <Header />
      <Routes>
        <Route path="/" element={<Home />} />
      </Routes>
    </MemoryRouter>
  )
}

// the card titles are h3 headings so this gets the ones showing;
function cardTitles() {
  return screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
}

beforeEach(() => localStorage.clear())

describe('Header search', () => {
  it('filters the home page when you search from the header', async () => {
    const user = userEvent.setup()
    renderApp()

    await user.type(screen.getByLabelText('Search all recipes'), 'tagine{enter}')

    expect(cardTitles()).toEqual(['Lamb Tagine'])
    // the search box on the home page shows the same word;
    expect(screen.getByPlaceholderText('Search recipes...')).toHaveValue('tagine')
  })

  it('reads the search from the url', () => {
    renderApp('/?q=risotto')

    expect(cardTitles()).toEqual(['Saffron Risotto'])
  })

  it('finds recipes by an ingredient', () => {
    // coconut milk is only in the chickpea curry;
    renderApp('/?q=coconut')
    expect(cardTitles()).toEqual(['Chickpea Curry'])
  })
})
