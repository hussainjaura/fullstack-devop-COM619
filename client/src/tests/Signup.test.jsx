import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { beforeEach, vi } from 'vitest'
import { AuthContext } from '../lib/auth.js'
import Signup from '../pages/Signup.jsx'

const authenticate = vi.fn()

function renderSignup() {
  render(
    <MemoryRouter initialEntries={['/signup']}>
      <AuthContext.Provider
        value={{ user: null, loading: false, authenticate }}
      >
        <Routes>
          <Route path="/signup" element={<Signup />} />
          <Route path="/profile" element={<p>Profile page</p>} />
        </Routes>
      </AuthContext.Provider>
    </MemoryRouter>
  )
}

async function fillForm(user) {
  await user.type(screen.getByLabelText('Username'), 'Matt')
  await user.type(screen.getByLabelText('Email'), 'matt@example.com')
  await user.type(screen.getByLabelText('Password'), 'longpassword123')
  await user.click(
    screen.getByLabelText('I agree to the terms and privacy notice.')
  )
}

beforeEach(() => {
  authenticate.mockReset()
})

describe('Sign up page', () => {
  it('requires account details, a 12-character password and agreement', async () => {
    const user = userEvent.setup()
    renderSignup()

    expect(screen.getByLabelText('Username')).toBeRequired()
    expect(screen.getByLabelText('Email')).toBeRequired()
    expect(screen.getByLabelText('Email')).toHaveAttribute('type', 'email')
    expect(screen.getByLabelText('Password')).toBeRequired()
    expect(screen.getByLabelText('Password'))
      .toHaveAttribute('minlength', '12')
    expect(
      screen.getByLabelText('I agree to the terms and privacy notice.')
    ).toBeRequired()

    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(authenticate).not.toHaveBeenCalled()
    expect(screen.queryByText('Profile page')).not.toBeInTheDocument()
  })

  it('registers with the entered details and opens the profile', async () => {
    authenticate.mockResolvedValue(undefined)

    const user = userEvent.setup()
    renderSignup()
    await fillForm(user)

    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(await screen.findByText('Profile page')).toBeInTheDocument()
    expect(authenticate).toHaveBeenCalledTimes(1)
    expect(authenticate).toHaveBeenCalledWith('register', {
      username: 'Matt',
      email: 'matt@example.com',
      password: 'longpassword123',
    })
  })

  it('shows a registration error and allows another attempt', async () => {
    authenticate.mockRejectedValue(new Error('Email already registered.'))

    const user = userEvent.setup()
    renderSignup()
    await fillForm(user)

    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(await screen.findByRole('alert'))
      .toHaveTextContent('Email already registered.')
    expect(screen.queryByText('Profile page')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Create account' }))
      .toBeEnabled()
  })
})