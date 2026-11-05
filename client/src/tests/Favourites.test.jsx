import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { beforeEach, vi } from 'vitest'
import { AuthContext } from '../lib/auth.js'
import { api, isRecipeSaved } from '../lib/api.js'
import RecipeDetail from '../pages/RecipeDetail.jsx'
import { formatTemperature } from '../data/preferences.js'

vi.mock('../lib/api.js', () => ({
  api: vi.fn(),
  isRecipeSaved: vi.fn(),
}))

const recipe = {
  id: 5,
  title: 'Lemon Drizzle Cake',
  author: 'Ellie',
  time: 50,
  servings: 4,
  difficulty: 'Easy',
  ingredients: [
    { name: 'Flour', quantity: '225', unit: 'g' },
  ],
  instructions: ['Bake at 180C for 40 minutes.'],
}

function renderRecipe(id) {
  render(
    <MemoryRouter initialEntries={[`/recipes/${id}`]}>
      <AuthContext.Provider
        value={{ user: { id: 'test-user', name: 'Matt' }, loading: false }}
      >
        <Routes>
          <Route path="/recipes/:id" element={<RecipeDetail />} />
        </Routes>
      </AuthContext.Provider>
    </MemoryRouter>
  )
}

beforeEach(() => {
  localStorage.clear()
  api.mockReset()
  isRecipeSaved.mockReset()

  isRecipeSaved.mockResolvedValue(false)

  api.mockImplementation(async (path, options = {}) => {
    if (path === '/recipes/5' && !options.method) {
      return { data: recipe }
    }

    if (
      path === '/recipes/5/favorite' &&
      ['PUT', 'DELETE'].includes(options.method)
    ) {
      return null
    }

    throw new Error(`Unexpected request: ${path}`)
  })
})

describe('Saving favourites', () => {
  it('saves and unsaves a recipe through the API', async () => {
    const user = userEvent.setup()
    renderRecipe(5)

    const saveButton = await screen.findByRole('button', {
      name: 'Save recipe',
    })

    await user.click(saveButton)

    await waitFor(() => {
      expect(api).toHaveBeenCalledWith('/recipes/5/favorite', {
        method: 'PUT',
      })
      expect(
        screen.getByRole('button', { name: 'Unsave recipe' })
      ).toBeEnabled()
    })

    await user.click(
      screen.getByRole('button', { name: 'Unsave recipe' })
    )

    await waitFor(() => {
      expect(api).toHaveBeenCalledWith('/recipes/5/favorite', {
        method: 'DELETE',
      })
      expect(
        screen.getByRole('button', { name: 'Save recipe' })
      ).toBeEnabled()
    })
  })
})

describe('Oven temperature', () => {
  it('leaves celsius alone by default', () => {
    expect(formatTemperature('Bake at 180C for 40 minutes.', 'C'))
      .toBe('Bake at 180C for 40 minutes.')
  })

  it('changes to fahrenheit rounded to the nearest 5', () => {
    expect(formatTemperature('Bake at 180C for 40 minutes.', 'F'))
      .toBe('Bake at 355F for 40 minutes.')
  })

  it('shows fahrenheit on the recipe page when it is picked', async () => {
    localStorage.setItem('preferences', JSON.stringify({ oven: 'F' }))
    renderRecipe(5)

    expect(
      await screen.findByText('Bake at 355F for 40 minutes.')
    ).toBeInTheDocument()

    // Wait for the saved-recipe check to finish too.
    await screen.findByRole('button', { name: 'Save recipe' })
  })
})