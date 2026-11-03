// tests for the like button and the comments on the recipe page:
// same as the other recipe tests the router starts on the recipe url:

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import RecipeDetail from '../pages/RecipeDetail.jsx'

function renderRecipe(id) {
  render(
    <MemoryRouter initialEntries={[`/recipes/${id}`]}>
      <Routes>
        <Route path="/recipes/:id" element={<RecipeDetail />} />
      </Routes>
    </MemoryRouter>
  )
}

function logInAs(name) {
  localStorage.setItem('currentUser', JSON.stringify({ name, email: 'test@example.com', bio: '' }))
}

beforeEach(() => localStorage.clear())

describe('Likes', () => {
  it('adds one to the count when liked and takes it off again', async () => {
    const user = userEvent.setup()
    // recipe 4 is the chickpea curry which starts on 203 likes:
    renderRecipe(4)

    await user.click(screen.getByRole('button', { name: '♡ Like · 203' }))
    expect(screen.getByRole('button', { name: '♥ Liked · 204' })).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: '♥ Liked · 204' }))
    expect(screen.getByRole('button', { name: '♡ Like · 203' })).toBeInTheDocument()
  })
})

describe('Comments', () => {
  it('asks guests to log in before commenting', () => {
    renderRecipe(4)

    expect(screen.getByText('to leave a comment.')).toBeInTheDocument()
    expect(screen.queryByLabelText('Write a comment')).not.toBeInTheDocument()
  })

  it('posts a comment and updates the count', async () => {
    const user = userEvent.setup()
    logInAs('Hussain')
    renderRecipe(4)

    await user.type(screen.getByLabelText('Write a comment'), 'Lovely with rice.')
    await user.click(screen.getByRole('button', { name: 'Post comment' }))

    expect(screen.getByText('Lovely with rice.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Comments (1)' })).toBeInTheDocument()
    // the pill at the top goes up as well;
    expect(screen.getByRole('link', { name: '1 comment' })).toBeInTheDocument()
    // the box is emptied after posting;
    expect(screen.getByLabelText('Write a comment')).toHaveValue('')
  })

  it('lets you delete your own comment', async () => {
    const user = userEvent.setup()
    logInAs('Hussain')
    renderRecipe(4)

    await user.type(screen.getByLabelText('Write a comment'), 'Too spicy for me.')
    await user.click(screen.getByRole('button', { name: 'Post comment' }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))

    expect(screen.queryByText('Too spicy for me.')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Comments (0)' })).toBeInTheDocument()
  })
})
