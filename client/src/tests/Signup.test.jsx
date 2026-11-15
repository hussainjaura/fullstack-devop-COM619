import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Routes, Route } from 'react-router-dom'
import Signup from '../pages/Signup.jsx'
import { useAuth } from '../lib/auth.js'
import { mockApi, renderPage, cook, response } from './helpers.jsx'

function ProfileDestination() {
  const { user } = useAuth()
  return <p>Signed in as {user?.name}</p>
}
function renderSignup() {
  renderPage(<Routes><Route path="/signup" element={<Signup />} /><Route path="/profile" element={<ProfileDestination />} /></Routes>, ['/signup'])
}
async function fillSignup() {
  const user = userEvent.setup()
  await user.type(await screen.findByLabelText('Username'), 'Hussain')
  await user.type(screen.getByLabelText('Email'), 'test@example.com')
  await user.type(screen.getByLabelText('Password'), 'longpassword123')
  await user.click(screen.getByLabelText('I agree to the terms and privacy notice.'))
  await user.click(screen.getByRole('button', { name: 'Create account' }))
}
it('requires account fields and consent before submitting', async () => {
  const requests = mockApi()
  renderSignup()
  await userEvent.setup().click(await screen.findByRole('button', { name: 'Create account' }))
  expect(screen.getByLabelText('Username')).toBeInvalid()
  expect(screen.getByLabelText('Email')).toBeInvalid()
  expect(screen.getByLabelText('Password')).toBeInvalid()
  expect(screen.getByLabelText('Password')).toHaveAttribute('minlength', '12')
  expect(screen.getByLabelText('I agree to the terms and privacy notice.')).toBeInvalid()
  expect(requests.mock.calls.some(([path]) => path === '/api/auth/register')).toBe(false)
})
it('registers through the API and updates the authenticated context', async () => {
  const requests = mockApi({ 'POST /api/auth/register': { data: cook } })
  renderSignup()
  await fillSignup()
  expect(await screen.findByText('Signed in as Hussain')).toBeInTheDocument()
  expect(requests).toHaveBeenCalledWith('/api/auth/register', expect.objectContaining({ method: 'POST', body: JSON.stringify({ username: 'Hussain', email: 'test@example.com', password: 'longpassword123' }) }))
  expect(JSON.stringify(localStorage)).not.toContain('longpassword123')
})
it('shows registration errors and keeps the form available', async () => {
  mockApi({ 'POST /api/auth/register': () => response({ error: { message: 'Email already registered.' } }, 409) })
  renderSignup()
  await fillSignup()
  expect(await screen.findByRole('alert')).toHaveTextContent('Email already registered.')
  expect(screen.getByRole('button', { name: 'Create account' })).toBeEnabled()
})
