// tests for the like button and the comments on the recipe page:
// same as the other recipe tests the router starts on the recipe url and the api is faked:

import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Routes, Route } from 'react-router-dom'
import RecipeDetail from '../pages/RecipeDetail.jsx'
import { mockApi, renderPage, cook, curry, page, response } from './helpers.jsx'

// the chickpea curry starts on 203 likes for these tests:
const likedCurry = { ...curry, likeCount: 203 }

// passing cook logs you in as Hussain, leaving it out means you are a guest:
function renderRecipe(user = null) {
  const requests = mockApi({
    'GET /api/recipes/4': { data: likedCurry },
    'GET /api/me/favorites?limit=100&page=1': page([]),
    'PUT /api/recipes/4/like': () => response(null, 204),
    'DELETE /api/recipes/4/like': () => response(null, 204),
  }, user)
  renderPage(<Routes><Route path="/recipes/:id" element={<RecipeDetail />} /></Routes>, ['/recipes/4'])
  return requests
}

describe('Likes', () => {
  it('adds one to the count when liked and takes it off again', async () => {
    const user = userEvent.setup()
    const requests = renderRecipe(cook)

    await user.click(await screen.findByRole('button', { name: '♡ Like · 203' }))
    expect(await screen.findByRole('button', { name: '♥ Liked · 204' })).toHaveAttribute('aria-pressed', 'true')
    expect(requests).toHaveBeenCalledWith('/api/recipes/4/like', expect.objectContaining({ method: 'PUT' }))

    await user.click(screen.getByRole('button', { name: '♥ Liked · 204' }))
    expect(await screen.findByRole('button', { name: '♡ Like · 203' })).toBeInTheDocument()
  })
})

describe('Comments', () => {
  it('asks guests to log in before commenting', async () => {
    renderRecipe()

    expect(await screen.findByText('to leave a comment.')).toBeInTheDocument()
    expect(screen.queryByLabelText('Write a comment')).not.toBeInTheDocument()
  })

  it('posts a comment and updates the count', async () => {
    const user = userEvent.setup()
    renderRecipe(cook)

    await user.type(await screen.findByLabelText('Write a comment'), 'Lovely with rice.')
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
    renderRecipe(cook)

    await user.type(await screen.findByLabelText('Write a comment'), 'Too spicy for me.')
    await user.click(screen.getByRole('button', { name: 'Post comment' }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))

    expect(screen.queryByText('Too spicy for me.')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Comments (0)' })).toBeInTheDocument()
  })
})
