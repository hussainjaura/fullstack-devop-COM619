// tests for the profile page with the three tabs and the settings;
// a user is put in localStorage first so the page thinks someone is logged in:

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import Profile from '../pages/Profile.jsx'
import { getPreferences } from '../data/preferences.js'

function renderProfile() {
  render(
    <MemoryRouter>
      <Profile />
    </MemoryRouter>
  )
}

function logInAs(name) {
  localStorage.setItem('currentUser', JSON.stringify({ name, email: 'test@example.com', bio: 'Home cook.' }))
}

beforeEach(() => {
  localStorage.clear()
  document.documentElement.dataset.theme = 'light'
})

describe('Profile page', () => {
  it('asks guests to log in', () => {
    renderProfile()

    expect(screen.getByText('Log in or sign up to see your recipes and favourites.')).toBeInTheDocument()
  })

  it('shows the name, bio and counts for a logged in user', () => {
    logInAs('Hussain')
    renderProfile()

    expect(screen.getByRole('heading', { level: 1, name: 'Hussain' })).toBeInTheDocument()
    expect(screen.getByText('Home cook.')).toBeInTheDocument()
    expect(screen.getByText('recipes').parentElement).toHaveTextContent('0 recipes')
  })

  it('shows saved recipes in the Favourites tab', async () => {
    const user = userEvent.setup()
    logInAs('Hussain')
    // recipe 4 is the chickpea curry in the placeholder data:
    localStorage.setItem('favourites', JSON.stringify([4]))
    renderProfile()

    await user.click(screen.getByRole('tab', { name: 'Favourites' }))

    expect(screen.getByRole('heading', { level: 3, name: 'Chickpea Curry' })).toBeInTheDocument()
  })

  it('saves a new display name from the settings tab', async () => {
    const user = userEvent.setup()
    logInAs('Hussain')
    renderProfile()

    await user.click(screen.getByRole('tab', { name: 'Settings' }))
    const nameBox = screen.getByLabelText('Display name')
    await user.clear(nameBox)
    await user.type(nameBox, 'Hussain J')
    await user.click(screen.getByRole('button', { name: 'Save profile' }))

    expect(screen.getByRole('status')).toHaveTextContent('Profile saved.')
    expect(screen.getByRole('heading', { level: 1, name: 'Hussain J' })).toBeInTheDocument()
  })

  it('turns dark mode on and remembers it', async () => {
    const user = userEvent.setup()
    logInAs('Hussain')
    renderProfile()

    await user.click(screen.getByRole('tab', { name: 'Settings' }))
    await user.click(screen.getByRole('switch', { name: 'Dark mode' }))

    expect(screen.getByRole('switch', { name: 'Dark mode' })).toHaveAttribute('aria-checked', 'true')
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(getPreferences().darkMode).toBe(true)
  })
})
