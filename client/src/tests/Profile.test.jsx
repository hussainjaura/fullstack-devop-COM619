import { screen, within } from '@testing-library/react'
import { Routes, Route } from 'react-router-dom'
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
