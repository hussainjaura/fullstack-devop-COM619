import { render, screen, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { beforeEach, vi } from 'vitest'
import { AuthContext } from '../lib/auth.js'
import { api } from '../lib/api.js'
import RecipeDetail from '../pages/RecipeDetail.jsx'

vi.mock('../lib/api.js', () => ({
  api: vi.fn(),
  isRecipeSaved: vi.fn(),
}))

// Fixed API data keeps these tests independent of the database.
const recipe = {
  id: 4,
  title: 'Chickpea Curry',
  author: 'Ravi',
  description: 'A simple chickpea curry.',
  time: 35,
  servings: 4,
  difficulty: 'Easy',
  tags: ['curry'],
  ingredients: [
    { name: 'Chickpeas', quantity: '2', unit: 'tins' },
  ],
  instructions: [
    'Fry the onion.',
    'Add the curry paste.',
    'Add chickpeas and tomatoes.',
    'Simmer and serve.',
  ],
}

function renderRecipe(id) {
  render(
    <MemoryRouter initialEntries={[`/recipes/${id}`]}>
      <AuthContext.Provider value={{ user: null, loading: false }}>
        <Routes>
          <Route path="/recipes/:id" element={<RecipeDetail />} />
        </Routes>
      </AuthContext.Provider>
    </MemoryRouter>
  )
}

beforeEach(() => {
  api.mockReset()
  localStorage.clear()
  api.mockResolvedValue({ data: recipe })
})

describe('Recipe detail page', () => {
  it('shows the title and the author', async () => {
    renderRecipe(4)

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Chickpea Curry',
      })
    ).toBeInTheDocument()

    expect(screen.getByText('by Ravi')).toBeInTheDocument()
    expect(api.mock.calls[0][0]).toBe('/recipes/4')
  })

  it('shows time serves and difficulty in the stat boxes', async () => {
    renderRecipe(4)

    await screen.findByRole('heading', { level: 1 })

    expect(screen.getByText('Total time').nextSibling)
      .toHaveTextContent('35 mins')
    expect(screen.getByText('Serves').nextSibling)
      .toHaveTextContent('4')
    expect(screen.getByText('Difficulty').nextSibling)
      .toHaveTextContent('Easy')
  })

  it('numbers every method step', async () => {
    renderRecipe(4)

    await screen.findByRole('heading', { level: 1 })

    const method = screen.getAllByRole('list').find(
      list => list.tagName === 'OL'
    )

    const steps = within(method).getAllByRole('listitem')
    expect(steps).toHaveLength(4)

    steps.forEach((step, index) => {
      expect(within(step).getByText(String(index + 1)))
        .toBeInTheDocument()
      expect(within(step).getByText(recipe.instructions[index]))
        .toBeInTheDocument()
    })
  })

  it('shows a message for a recipe that does not exist', async () => {
    const error = new Error('Recipe not found.')
    error.status = 404
    api.mockRejectedValue(error)

    renderRecipe(999)

    expect(await screen.findByRole('alert'))
      .toHaveTextContent('Recipe not found.')
    expect(screen.queryByRole('heading', { level: 1 }))
      .not.toBeInTheDocument()
  })
})