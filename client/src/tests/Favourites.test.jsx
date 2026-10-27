// tests for the Save button on the recipe page and the oven temperature preference;

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import RecipeDetail from '../pages/RecipeDetail.jsx'
import { getFavouriteIds } from '../data/favourites.js'
import { formatTemperature } from '../data/preferences.js'

function renderRecipe(id) {
  render(
    <MemoryRouter initialEntries={[`/recipes/${id}`]}>
      <Routes>
        <Route path="/recipes/:id" element={<RecipeDetail />} />
      </Routes>
    </MemoryRouter>
  )
}

beforeEach(() => localStorage.clear())

describe('Saving favourites', () => {
  it('saves and unsaves a recipe', async () => {
    const user = userEvent.setup()
    renderRecipe(4)

    await user.click(screen.getByRole('button', { name: '♡ Save' }))
    expect(screen.getByRole('button', { name: '♥ Saved' })).toHaveAttribute('aria-pressed', 'true')
    expect(getFavouriteIds()).toEqual([4])

    // clicking again takes it back off the list:
    await user.click(screen.getByRole('button', { name: '♥ Saved' }))
    expect(getFavouriteIds()).toEqual([])
  })
})

describe('Oven temperature', () => {
  it('leaves celsius alone by default', () => {
    expect(formatTemperature('Bake at 180C for 40 minutes.', 'C')).toBe('Bake at 180C for 40 minutes.')
  })

  it('changes to fahrenheit rounded to the nearest 5', () => {
    expect(formatTemperature('Bake at 180C for 40 minutes.', 'F')).toBe('Bake at 355F for 40 minutes.')
  })

  it('shows fahrenheit on the recipe page when it is picked', () => {
    localStorage.setItem('preferences', JSON.stringify({ oven: 'F' }))
    // recipe 5 is the lemon drizzle cake which bakes at 180C:
    renderRecipe(5)

    expect(screen.getByText('Bake at 355F for 40 minutes.')).toBeInTheDocument()
  })
})
