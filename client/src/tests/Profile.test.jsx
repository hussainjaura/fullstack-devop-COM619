import { render, screen, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import { beforeEach, vi } from 'vitest'
import { AuthContext } from '../lib/auth.js'
import { api } from '../lib/api.js'
import Profile from '../pages/Profile.jsx'

vi.mock('../lib/api.js', () => ({
  api: vi.fn(),
}))

const account = {
  id: 'test-user',
  name: 'Matt',
}

const savedRecipe = {
  id: 4,
  title: 'Chickpea Curry',
  author: 'Ravi',
  time: 35,
  difficulty: 'Easy',
  likeCount: 0,
  likedByMe: false,
}

const ownRecipe = {
  id: 5,
  title: 'Matt test pasta',
  author: 'Matt',
  time: 15,
  difficulty: 'Easy',
  likeCount: 0,
  likedByMe: false,
}

function LoginDestination() {
  const location = useLocation()

  return (
    <>
      <p>Login page</p>
      <p>Return to: {location.state?.from}</p>
    </>
  )
}

function renderProfile(auth = {}) {
  render(
    <MemoryRouter initialEntries={['/profile']}>
      <AuthContext.Provider
        value={{
          user: null,
          loading: false,
          error: null,
          ...auth,
        }}
      >
        <Routes>
          <Route path="/profile" element={<Profile />} />
          <Route path="/login" element={<LoginDestination />} />
        </Routes>
      </AuthContext.Provider>
    </MemoryRouter>
  )
}

beforeEach(() => {
  api.mockReset()

  api.mockImplementation(async (path) => {
    const url = new URL(path, 'http://localhost')
    let recipes

    if (url.pathname === '/me/favorites') {
      recipes = [savedRecipe]
    } else if (url.pathname === '/me/recipes') {
      recipes = [ownRecipe]
    } else {
      throw new Error(`Unexpected request: ${path}`)
    }

    return {
      data: recipes,
      pagination: {
        page: 1,
        limit: 20,
        total: recipes.length,
        totalPages: 1,
      },
    }
  })
})

describe('Profile page', () => {
  it('redirects guests to login and remembers the profile destination', async () => {
    renderProfile()

    expect(await screen.findByText('Login page')).toBeInTheDocument()
    expect(screen.getByText('Return to: /profile')).toBeInTheDocument()
    expect(api).not.toHaveBeenCalled()
  })

  it('shows a message while checking the session', () => {
    renderProfile({ loading: true })

    expect(screen.getByRole('status'))
      .toHaveTextContent('Checking your session…')
    expect(api).not.toHaveBeenCalled()
  })

  it('shows a session error', () => {
    renderProfile({ error: 'Unable to check your session.' })

    expect(screen.getByRole('alert'))
      .toHaveTextContent('Unable to check your session.')
    expect(api).not.toHaveBeenCalled()
  })

  it('welcomes the user and shows saved and own recipes separately', async () => {
    renderProfile({ user: account })

    expect(screen.getByRole('heading', { name: 'My profile' }))
      .toBeInTheDocument()
    expect(screen.getByText('Welcome, Matt.')).toBeInTheDocument()

    const saved = screen.getByRole('region', { name: 'Saved recipes' })
    const mine = screen.getByRole('region', { name: 'My recipes' })

    expect(await within(saved).findByRole('heading', {
      name: 'Chickpea Curry',
    })).toBeInTheDocument()

    expect(await within(mine).findByRole('heading', {
      name: 'Matt test pasta',
    })).toBeInTheDocument()

    expect(within(saved).queryByText('Matt test pasta'))
      .not.toBeInTheDocument()
    expect(within(mine).queryByText('Chickpea Curry'))
      .not.toBeInTheDocument()
  })

  it('shows empty messages when both recipe lists are empty', async () => {
    api.mockResolvedValue({
      data: [],
      pagination: {
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 0,
      },
    })

    renderProfile({ user: account })

    expect(await screen.findAllByText('No recipes yet.')).toHaveLength(2)
    expect(screen.queryAllByRole('link')).toHaveLength(0)
  })
})