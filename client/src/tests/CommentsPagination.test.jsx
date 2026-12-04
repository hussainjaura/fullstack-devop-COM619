import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Comments from '../components/Comments.jsx'
import { cook, mockApi, renderPage, response } from './helpers.jsx'

const comment = (id) => ({ id, body: `Comment ${id}`, author: { id: cook.id, name: cook.name }, createdAt: '2026-12-01T12:00:00Z' })
const result = (data, page, total = 21) => ({ data, pagination: { page, limit: 20, total, totalPages: Math.ceil(total / 20) } })

it('shows the total and lets the reader reach the next comments page', async () => {
  mockApi({
    'GET /api/recipes/4/comments': result(Array.from({ length: 20 }, (_, i) => comment(String(i))), 1),
    'GET /api/recipes/4/comments?page=2': result([comment('last')], 2),
  })
  renderPage(<Comments recipeId={4} />)
  expect(await screen.findByRole('heading', { name: 'Comments (21)' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Next comments' }))
  expect(await screen.findByText('Comment last')).toBeInTheDocument()
  expect(screen.queryByText('Comment 0')).not.toBeInTheDocument()
})

it('prevents posting until the initial comments request finishes', async () => {
  let resolve
  mockApi({ 'GET /api/recipes/4/comments': () => new Promise(r => { resolve = r }) }, cook)
  renderPage(<Comments recipeId={4} />)
  expect(await screen.findByRole('button', { name: 'Post comment' })).toBeDisabled()
  await act(async () => resolve(response(result([], 1, 0))))
  expect(screen.getByRole('button', { name: 'Post comment' })).toBeEnabled()
})

it('finds the final page after another user posts across a page boundary', async () => {
  let posted = false
  mockApi({
    'GET /api/recipes/4/comments': () => response(result(Array.from({ length: posted ? 20 : 19 }, (_, i) => comment(String(i))), 1, posted ? 21 : 19)),
    'POST /api/recipes/4/comments': () => { posted = true; return response({ data: comment('mine') }, 201) },
    'GET /api/recipes/4/comments?page=2': result([comment('mine')], 2, 21),
  }, cook)
  renderPage(<Comments recipeId={4} />)
  await screen.findByRole('heading', { name: 'Comments (19)' })
  await userEvent.type(screen.getByLabelText('Write a comment'), 'My new comment')
  await userEvent.click(screen.getByRole('button', { name: 'Post comment' }))
  expect(await screen.findByText('Comment mine')).toBeInTheDocument()
})
