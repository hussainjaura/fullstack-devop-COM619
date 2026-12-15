// tests for the bottom bar from the figma phone screen;
// the css hides it on big screens but jsdom has no screen size so it is always in the page here;

import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import BottomNav from '../components/BottomNav.jsx'

// starts on a chosen page so we can check which link is lit up;
function renderNav(path = '/') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <BottomNav />
    </MemoryRouter>
  )
}

describe('Phone bottom nav', () => {
  it('has the four links from the figma phone screen', () => {
    renderNav()

    const nav = screen.getByRole('navigation', { name: 'Phone navigation' })
    expect(within(nav).getAllByRole('link')).toHaveLength(4)
    expect(within(nav).getByRole('link', { name: 'Browse' })).toHaveAttribute('href', '/')
    expect(within(nav).getByRole('link', { name: 'Favourites' })).toHaveAttribute('href', '/profile')
    expect(within(nav).getByRole('link', { name: 'Create' })).toHaveAttribute('href', '/recipes/new')
    expect(within(nav).getByRole('link', { name: 'Profile' })).toHaveAttribute('href', '/profile')
  })

  it('lights up the link for the page you are on', () => {
    renderNav('/recipes/new')

    // navlink adds the active class to the link that matches the url;
    expect(screen.getByRole('link', { name: 'Create' })).toHaveClass('active')
    expect(screen.getByRole('link', { name: 'Browse' })).not.toHaveClass('active')
  })
})
