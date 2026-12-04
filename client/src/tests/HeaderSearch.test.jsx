// tests for the search box in the header and the ?q= in the url;
// the header and home page are rendered together so searching from the header can be checked;
// the matching is done by the recipes api now so these check the right search gets sent to it:

import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Routes, Route } from 'react-router-dom'
import Header from '../components/Header.jsx'
import Home from '../pages/Home.jsx'
import { mockApi, renderPage, page, recipes, curry, risotto, tagine } from './helpers.jsx'

function renderApp(url = '/') {
  mockApi({
    'GET /api/recipes?page=1&limit=20': page(recipes),
    'GET /api/recipes?page=1&limit=20&q=tagine': page([tagine]),
    'GET /api/recipes?page=1&limit=20&q=risotto': page([risotto]),
    'GET /api/recipes?page=1&limit=20&q=coconut': page([curry]),
  })
  renderPage(
    <>
      <Header />
      <Routes>
        <Route path="/" element={<Home />} />
      </Routes>
    </>,
    [url]
  )
}

// the card titles are h3 headings so this gets the ones showing;
function cardTitles() {
  return screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
}

describe('Header search', () => {
  it('filters the home page when you search from the header', async () => {
    const user = userEvent.setup()
    renderApp()
    await screen.findByText('Lamb Tagine')

    await user.type(screen.getByLabelText('Search all recipes'), 'tagine{enter}')

    // waitFor keeps checking until the debounce and the api are done:
    await waitFor(() => expect(cardTitles()).toEqual(['Lamb Tagine']))
    // the search box on the home page shows the same word;
    expect(screen.getByPlaceholderText('Search recipes...')).toHaveValue('tagine')
  })

  it('reads the search from the url', async () => {
    renderApp('/?q=risotto')

    expect(await screen.findByText('Saffron Risotto')).toBeInTheDocument()
    expect(cardTitles()).toEqual(['Saffron Risotto'])
  })

  it('finds recipes by an ingredient', async () => {
    // coconut milk is only in the chickpea curry;
    renderApp('/?q=coconut')

    expect(await screen.findByText('Chickpea Curry')).toBeInTheDocument()
    expect(cardTitles()).toEqual(['Chickpea Curry'])
  })
})
