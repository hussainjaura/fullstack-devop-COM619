/* global cy, describe, it */
// Public pages, navigation and error states (no account needed).

describe('Home page and navigation', () => {
  it('shows the hero, search box and recipe list', () => {
    cy.visit('/')
    cy.contains('h1', 'Find something good to cook tonight.').should('be.visible')
    cy.contains('h2', 'Latest recipes').should('be.visible')
    cy.get('input[type="search"][aria-label="Search recipes"]').should('be.visible')
    // Either recipe cards or the empty message, never a stuck loading state.
    cy.contains('Loading recipes…').should('not.exist')
    cy.get('body').then($body => {
      if ($body.find('.recipe-card').length === 0) cy.contains('No recipes yet.').should('be.visible')
    })
  })

  it('header links go to the right pages for a guest', () => {
    cy.visit('/')
    cy.get('header').contains('a', 'Log in').click()
    cy.location('pathname').should('eq', '/login')
    cy.contains('h1', 'Log in').should('be.visible')

    cy.get('header').contains('a', 'Sign up').click()
    cy.location('pathname').should('eq', '/signup')
    cy.contains('h1', 'Sign up').should('be.visible')

    cy.get('header').contains('a', 'Browse').click()
    cy.location('pathname').should('eq', '/')
  })

  it('"Create a free account" sends guests to sign up', () => {
    cy.visit('/')
    cy.contains('button', 'Create a free account').click()
    cy.location('pathname').should('eq', '/signup')
  })

  it('shows a message for unknown pages', () => {
    cy.visit('/this-page-does-not-exist')
    cy.contains('Page not found.').should('be.visible')
  })

  it('shows an error for a recipe that does not exist', () => {
    cy.visit('/recipes/9223372036854775807')
    cy.get('[role="alert"]').should('contain', 'Recipe not found')
  })

  it('shows an error when the server cannot be reached', () => {
    cy.intercept('GET', '/api/recipes?*', { forceNetworkError: true })
    cy.visit('/')
    cy.get('[role="alert"]').should('contain', 'Unable to reach the server')
  })

  it('guests are redirected from the profile page to log in', () => {
    cy.visit('/profile')
    cy.location('pathname').should('eq', '/login')
  })
})
