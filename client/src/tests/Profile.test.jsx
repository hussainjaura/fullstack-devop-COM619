import { screen, within, waitFor } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
import userEvent from '@testing-library/user-event'
import Profile from '../pages/Profile.jsx'
import { mockApi, renderPage, cook, curry, pasta, page, response } from './helpers.jsx'

it('redirects guests to login even with a stale local-storage user', async () => {
  localStorage.setItem('currentUser', JSON.stringify(cook))
  mockApi()
  renderPage(<Routes><Route path="/profile" element={<Profile />} /><Route path="/login" element={<p>Login page</p>} /></Routes>, ['/profile'])
  expect(await screen.findByText('Login page')).toBeInTheDocument()
})
it('shows the authenticated user and their API recipe lists', async () => {
  mockApi({ 'GET /api/me/favorites?page=1&limit=20': page([curry]), 'GET /api/me/recipes?page=1&limit=20': page([pasta]) }, cook)
  renderPage(<Profile />)
  expect(await screen.findByText('Welcome, Hussain.')).toBeInTheDocument()
  expect(await within(screen.getByRole('region', { name: 'Favourite recipes' })).findByRole('heading', { name: 'Chickpea Curry' })).toBeInTheDocument()
  expect(await within(screen.getByRole('region', { name: 'My recipes' })).findByRole('heading', { name: 'Basil Pesto Pasta' })).toBeInTheDocument()
})
it('shows empty account lists', async () => {
  mockApi({ 'GET /api/me/favorites?page=1&limit=20': page([]), 'GET /api/me/recipes?page=1&limit=20': page([]) }, cook)
  renderPage(<Profile />)
  expect(await screen.findAllByText('No recipes yet.')).toHaveLength(2)
})
it('reports a session failure without showing private lists', async () => {
  const requests = mockApi()
  requests.mockImplementation(async () => response({ error: { message: 'Session unavailable.' } }, 503))
  renderPage(<Profile />)
  expect(await screen.findByRole('alert')).toHaveTextContent('Session unavailable.')
  expect(screen.queryByRole('heading', { name: 'Favourite recipes' })).not.toBeInTheDocument()
})
// saving the edit profile form sends a PATCH and the welcome message shows the new name:
it('edits the profile name and bio', async () => {
  const lists = { 'GET /api/me/favorites?page=1&limit=20': page([]), 'GET /api/me/recipes?page=1&limit=20': page([]) }
  const requests = mockApi({ ...lists, 'GET /api/me': { data: { ...cook, bio: '' } }, 'PATCH /api/me': { data: { ...cook, name: 'Hussain J', bio: 'I like curry' } } }, cook)
  const user = userEvent.setup()
  renderPage(<Profile />)
  await user.click(await screen.findByRole('button', { name: 'Edit profile' }))
  const name = await screen.findByLabelText('Name')
  await user.clear(name)
  await user.type(name, 'Hussain J')
  await user.type(screen.getByLabelText('Bio'), 'I like curry')
  await user.click(screen.getByRole('button', { name: 'Save changes' }))
  expect(await screen.findByText('Welcome, Hussain J.')).toBeInTheDocument()
  // the bio should show on the profile once its saved:
  expect(screen.getByText('I like curry')).toBeInTheDocument()
  const patch = requests.mock.calls.find(([path, options]) => path === '/api/me' && options?.method === 'PATCH')
  expect(JSON.parse(patch[1].body)).toEqual({ name: 'Hussain J', email: 'test@example.com', bio: 'I like curry' })
})
// picking a picture uploads it straight away and the avatar switches from the letter to the picture:
it('uploads a profile picture', async () => {
  // jsdom doesnt have these so the preview gets a fake url:
  URL.createObjectURL = () => 'blob:preview'
  URL.revokeObjectURL = () => {}
  const lists = { 'GET /api/me/favorites?page=1&limit=20': page([]), 'GET /api/me/recipes?page=1&limit=20': page([]) }
  const picture = '/api/users/test-user/avatar?v=1'
  const requests = mockApi({ ...lists, 'GET /api/me': { data: { ...cook, bio: '' } }, 'PUT /api/me/avatar': { data: { ...cook, avatarUrl: picture } } }, cook)
  const user = userEvent.setup()
  const { container } = renderPage(<Profile />)
  await user.click(await screen.findByRole('button', { name: 'Edit profile' }))
  await user.upload(screen.getByLabelText('Profile picture'), new File(['png'], 'me.png', { type: 'image/png' }))
  expect(await screen.findByRole('button', { name: 'Remove picture' })).toBeInTheDocument()
  expect(container.querySelectorAll(`img[src="${picture}"]`)).toHaveLength(2)
  const upload = requests.mock.calls.find(([path]) => path === '/api/me/avatar')
  expect(upload[1]).toMatchObject({ method: 'PUT', headers: { 'Content-Type': 'image/png' } })
})
// 21 favourites means page 2 only has one, taking it off should go back to page 1 instead of a blank page:
it('goes back a page when the last favourite on a page is removed', async () => {
  const twenty = Array.from({ length: 20 }, (_, i) => ({ ...pasta, id: 100 + i, title: `Recipe ${i}` }))
  let removed = false
  mockApi({
    'GET /api/me/recipes?page=1&limit=20': page([]),
    'GET /api/me/favorites?page=1&limit=20': () => response(page(twenty, removed ? 1 : 2)),
    'GET /api/me/favorites?page=2&limit=20': () => response(removed ? { ...page([]), pagination: { page: 2, limit: 20, total: 20, totalPages: 1 } } : page([curry], 2)),
    'GET /api/me/favorites?limit=100&page=1': page([...twenty, curry]),
    'DELETE /api/recipes/4/favorite': () => { removed = true; return response(null, 204) },
  }, cook)
  const user = userEvent.setup()
  renderPage(<Profile />)
  const favourites = await screen.findByRole('region', { name: 'Favourite recipes' })
  await user.click(await within(favourites).findByRole('button', { name: 'Next' }))
  const star = await within(favourites).findByRole('button', { name: 'Favourite Chickpea Curry' })
  await waitFor(() => expect(star).toBeEnabled())
  await user.click(star)
  expect(await within(favourites).findByRole('heading', { name: 'Recipe 0' })).toBeInTheDocument()
})
