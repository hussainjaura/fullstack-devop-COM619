// tests for the new sign up page from the figma design;
// type into it like a user and check the error messages and where it goes after:

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import Signup from '../pages/Signup.jsx'
import { getCurrentUser } from '../data/auth.js'

// a fake profile route so we can see that it moved there after signing up:
function renderSignup() {
  render(
    <MemoryRouter initialEntries={['/signup']}>
      <Routes>
        <Route path="/signup" element={<Signup />} />
        <Route path="/profile" element={<p>Profile page</p>} />
      </Routes>
    </MemoryRouter>
  )
}

// localStorage stays between tests so it gets wiped before each one:
beforeEach(() => localStorage.clear())

describe('Sign up page', () => {
  it('shows every error when the form is sent empty', async () => {
    const user = userEvent.setup()
    renderSignup()

    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(screen.getByText('Please enter a display name.')).toBeInTheDocument()
    expect(screen.getByText('Please enter a valid email.')).toBeInTheDocument()
    expect(screen.getByText('Use at least 10 characters.')).toBeInTheDocument()
    expect(screen.getByText('Please agree to the terms to continue.')).toBeInTheDocument()
  })

  it('needs a password of at least 10 characters', async () => {
    const user = userEvent.setup()
    renderSignup()

    // 8 characters like in the figma screen so the error should show:
    await user.type(screen.getByLabelText('Password'), 'short123')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(screen.getByText('Use at least 10 characters.')).toBeInTheDocument()
    expect(screen.getByLabelText('Password')).toHaveAttribute('aria-invalid', 'true')
  })

  it('signs the user in and goes to the profile when everything is filled in', async () => {
    const user = userEvent.setup()
    renderSignup()

    await user.type(screen.getByLabelText('Display name'), 'Hussain')
    await user.type(screen.getByLabelText('Email'), 'hussain@example.com')
    await user.type(screen.getByLabelText('Password'), 'longpassword1')
    await user.click(screen.getByLabelText('I agree to the terms and privacy notice.'))
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(screen.getByText('Profile page')).toBeInTheDocument()
    expect(getCurrentUser().name).toBe('Hussain')
    // the password must NOT be saved in the browser:
    expect(JSON.stringify(localStorage)).not.toContain('longpassword1')
  })
})
