/* global Cypress, cy */
// Reusable API helpers so tests can set up data quickly instead of clicking through forms.
// The backend rejects writes whose Origin header does not match APP_URL, so we send it explicitly.

export const PASSWORD = 'cypress-test-passphrase'

const origin = () => new URL(Cypress.config('baseUrl')).origin

/** Creates a brand-new account (and signs in as it). Yields { username, email, password }. */
Cypress.Commands.add('apiRegister', (username = 'Cypress Cook') => {
  const email = `cypress-${Date.now()}-${Cypress._.random(1e6)}@example.com`
  return cy.request({
    method: 'POST', url: '/api/auth/register', headers: { Origin: origin() },
    body: { username, email, password: PASSWORD },
  }).then(response => {
    expect(response.status).to.eq(201)
    return { username, email, password: PASSWORD }
  })
})

/** Signs in through the API (sets the session cookie). */
Cypress.Commands.add('apiLogin', ({ email, password }) => {
  return cy.request({
    method: 'POST', url: '/api/auth/login', headers: { Origin: origin() },
    body: { email, password },
  }).its('status').should('eq', 200)
})

/** Creates a recipe as the signed-in user. Yields the stored recipe (with its id). */
Cypress.Commands.add('apiCreateRecipe', title => {
  return cy.request({
    method: 'POST', url: '/api/recipes', headers: { Origin: origin() },
    body: {
      title,
      ingredients: [{ name: 'Coriander', quantity: '1', unit: 'bunch' }],
      instructions: ['Chop the coriander.', 'Simmer for ten minutes.'],
      prepMinutes: 5, cookMinutes: 10, servings: 2, difficulty: 'easy',
    },
  }).then(response => {
    expect(response.status).to.eq(201)
    return response.body.data
  })
})

/** Deletes a recipe owned by the signed-in user (used for clean-up). */
Cypress.Commands.add('apiDeleteRecipe', id => {
  return cy.request({
    method: 'DELETE', url: `/api/recipes/${id}`, headers: { Origin: origin() },
    failOnStatusCode: false,
  })
})

/** Fills in and submits the log in form that is currently on screen. */
Cypress.Commands.add('loginThroughForm', ({ email, password }) => {
  cy.get('input[name="email"]').clear().type(email)
  cy.get('input[name="password"]').clear().type(password, { log: false })
  cy.get('form').contains('button', 'Log in').click()
})
