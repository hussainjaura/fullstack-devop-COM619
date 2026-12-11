// tests for the like button and the comments on the recipe page:
// same as the other recipe tests the router starts on the recipe url and the api is faked:

import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Routes, Route } from 'react-router-dom'
import RecipeDetail from '../pages/RecipeDetail.jsx'
import { mockApi, renderPage, cook, curry, page, response } from './helpers.jsx'

// the chickpea curry starts on 203 likes for these tests:
const likedCurry = { ...curry, likeCount: 203 }
// a comment hussain already left so there is something to edit and delete:
const oldComment = { id: 'c1', body: 'Too spicy for me.', createdAt: '2026-11-20T10:00:00Z', updatedAt: '2026-11-20T10:00:00Z', author: { id: cook.id, name: cook.name } }

// passing cook logs you in as Hussain, leaving it out means you are a guest:
function renderRecipe(user = null, comments = []) {
  const requests = mockApi({
    'GET /api/recipes/4': { data: likedCurry },
    'GET /api/me/favorites?limit=100&page=1': page([]),
    'PUT /api/recipes/4/like': () => response(null, 204),
    'DELETE /api/recipes/4/like': () => response(null, 204),
    // the comments api sends back what was posted or edited with the author on it:
    'GET /api/recipes/4/comments': () => response(page(comments)),
    'POST /api/recipes/4/comments': (options) => {
      const added = { ...oldComment, id: 'c2', body: JSON.parse(options.body).body }
      comments = [...comments, added]
      return response({ data: added }, 201)
    },
    'PATCH /api/recipes/4/comments/c1': (options) => {
      const updated = { ...oldComment, body: JSON.parse(options.body).body, updatedAt: '2026-11-21T10:00:00Z' }
      comments = comments.map(c => c.id === 'c1' ? updated : c)
      return response({ data: updated })
    },
    'DELETE /api/recipes/4/comments/c1': () => { comments = comments.filter(c => c.id !== 'c1'); return response(null, 204) },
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

    expect(await screen.findByText('Lovely with rice.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Comments (1)' })).toBeInTheDocument()
    // the pill at the top goes up as well;
    expect(screen.getByRole('link', { name: '1 comment' })).toBeInTheDocument()
    // the box is emptied after posting;
    expect(screen.getByLabelText('Write a comment')).toHaveValue('')
  })

  it('lets you delete your own comment after saying yes', async () => {
    const user = userEvent.setup()
    const requests = renderRecipe(cook, [oldComment])

    await user.click(await screen.findByRole('button', { name: 'Delete' }))
    await user.click(screen.getByRole('button', { name: 'Yes, delete' }))

    await waitFor(() => expect(screen.queryByText('Too spicy for me.')).not.toBeInTheDocument())
    expect(screen.getByRole('heading', { name: 'Comments (0)' })).toBeInTheDocument()
    expect(requests).toHaveBeenCalledWith('/api/recipes/4/comments/c1', expect.objectContaining({ method: 'DELETE' }))
  })

  it('lets you edit your own comment', async () => {
    const user = userEvent.setup()
    renderRecipe(cook, [oldComment])

    await user.click(await screen.findByRole('button', { name: 'Edit' }))
    const box = screen.getByLabelText('Edit your comment')
    await user.clear(box)
    await user.type(box, 'Better with less chilli.')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('Better with less chilli.')).toBeInTheDocument()
    expect(screen.getByText(/edited/)).toBeInTheDocument()
  })
  // posting before the comments had loaded used to get wiped when the slow GET came back:
  it('waits for the comments to load before you can post', async () => {
    const user = userEvent.setup()
    let finishLoading
    let initialRequest = true
    const requests = renderRecipe(cook, [oldComment])
    const fallback = requests.getMockImplementation()
    requests.mockImplementation((path, options = {}) => {
      if (initialRequest && path === '/api/recipes/4/comments' && !options.method) {
        initialRequest = false
        return new Promise(resolve => { finishLoading = () => resolve(response(page([oldComment]))) })
      }
      return fallback(path, options)
    })

    await user.type(await screen.findByLabelText('Write a comment'), 'Lovely with rice.')
    expect(screen.getByRole('button', { name: 'Post comment' })).toBeDisabled()
    await act(async () => finishLoading())
    await waitFor(() => expect(screen.getByRole('button', { name: 'Post comment' })).toBeEnabled())
    await user.click(screen.getByRole('button', { name: 'Post comment' }))

    expect(await screen.findByText('Lovely with rice.')).toBeInTheDocument()
    expect(screen.getByText('Too spicy for me.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Comments (2)' })).toBeInTheDocument()
  })
})
