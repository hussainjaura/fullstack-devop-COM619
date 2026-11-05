import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, vi } from 'vitest'
import { AuthContext } from '../lib/auth.js'
import { api } from '../lib/api.js'
import Home from '../pages/Home.jsx'

// Keep these tests independent of a running backend.
vi.mock('../lib/api.js', () => ({
  api: vi.fn(),
}))

const recipes = [
  {
    id: 1,
    title: 'Chickpea Curry',
    time: 35,
    difficulty: 'Easy',
    author: 'Ravi',
    likeCount: 0,
    likedByMe: false,
  },
  {
    id: 2,
    title: 'Lamb Tagine',
    time: 120,
    difficulty: 'Hard',
    author: 'Omar',
    likeCount: 0,
    likedByMe: false,
  },
]

function renderHome() {
  render(
    <MemoryRouter>
      <AuthContext.Provider value={{ user: null, loading: false }}>
        <Home />
      </AuthContext.Provider>
    </MemoryRouter>
  )
}

beforeEach(() => {
  api.mockReset()

  // Simulate the API returning recipes for the requested search.
  api.mockImplementation(async (path) => {
    const url = new URL(path, 'http://localhost')
    const search = url.searchParams.get('q') || ''

    const matches = recipes.filter(recipe =>
      recipe.title.toLowerCase().includes(search.toLowerCase())
    )

    return {
      data: matches,
      pagination: {
        page: 1,
        limit: 20,
        total: matches.length,
        totalPages: matches.length ? 1 : 0,
      },
    }
  })
})

describe('Home page search', () => {
  it('shows recipes returned by the API', async () => {
    renderHome()

    expect(await screen.findByText('Chickpea Curry')).toBeInTheDocument()
    expect(screen.getByText('Lamb Tagine')).toBeInTheDocument()
    expect(screen.getAllByRole('link')).toHaveLength(2)
  })

  it('sends the search to the API and shows its results', async () => {
    const user = userEvent.setup()
    renderHome()

    await screen.findByText('Lamb Tagine')
    await user.type(screen.getByRole('searchbox'), 'CURRY')

    await waitFor(() => {
      const requestedSearch = api.mock.calls.some(([path]) =>
        new URL(path, 'http://localhost').searchParams.get('q') === 'CURRY'
      )

      expect(requestedSearch).toBe(true)
      expect(screen.queryByText('Lamb Tagine')).not.toBeInTheDocument()
      expect(screen.getByText('Chickpea Curry')).toBeInTheDocument()
    })
  })

  it('shows a message when the API returns no matches', async () => {
    const user = userEvent.setup()
    renderHome()

    await screen.findByText('Chickpea Curry')
    await user.type(screen.getByRole('searchbox'), 'pizza')

    expect(
      await screen.findByText('No recipes match "pizza".')
    ).toBeInTheDocument()

    expect(screen.queryAllByRole('link')).toHaveLength(0)
  })
})