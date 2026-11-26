/* global cy, describe, it */
// Sign up, staying signed in, log out and log in.
import { PASSWORD } from '../support/commands.js'

describe('Accounts', () => {
  it('signs up, stays signed in after reload, logs out and logs back in', () => {
    const email = `cypress-signup-${Date.now()}@example.com`

    cy.visit('/signup')
    cy.get('input[name="username"]').type('Signup Cook')
    cy.get('input[name="email"]').type(email)
    cy.get('input[name="password"]').type(PASSWORD, { log: false })
    cy.get('input[type="checkbox"]').check()
    cy.contains('button', 'Create account').click()

    // New users land on their profile.
    cy.location('pathname').should('eq', '/profile')
    cy.contains('h1', 'My profile').should('be.visible')
    cy.contains('Welcome, Signup Cook.').should('be.visible')

    // The session cookie survives a page reload.
    cy.reload()
    cy.contains('button', 'Log out').should('be.visible')
    cy.get('header a[aria-label="My profile"]').should('have.text', 'S')

    // Log out returns the header to guest links.
    cy.contains('button', 'Log out').click()
    cy.get('header').contains('a', 'Log in').should('be.visible')

    // Wrong password shows an error, correct password signs in.
    cy.visit('/login')
    cy.loginThroughForm({ email, password: 'definitely-the-wrong-password' })
    cy.get('[role="alert"]').should('contain', 'Email or password is incorrect')
    cy.loginThroughForm({ email, password: PASSWORD })
    cy.contains('h1', 'My profile').should('be.visible')
  })

  it('does not allow two accounts with the same email', () => {
    cy.apiRegister().then(({ email }) => {
      cy.clearCookies()
      cy.visit('/signup')
      cy.get('input[name="username"]').type('Copy Cook')
      cy.get('input[name="email"]').type(email)
      cy.get('input[name="password"]').type(PASSWORD, { log: false })
      cy.get('input[type="checkbox"]').check()
      cy.contains('button', 'Create account').click()
      cy.get('[role="alert"]').should('contain', 'already exists')
      cy.location('pathname').should('eq', '/signup')
    })
  })

  it('signs a user out when their session is revoked', () => {
    cy.apiRegister()
    cy.visit('/')
    cy.contains('button', 'Log out').should('be.visible')
    // End the session behind the app's back, then visit a protected page.
    cy.window().then(win => win.fetch('/api/auth/logout', { method: 'POST' }))
    cy.get('header a[aria-label="My profile"]').click()
    cy.location('pathname').should('eq', '/login')
  })
})
