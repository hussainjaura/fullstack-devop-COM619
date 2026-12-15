/* global cy, describe, it, before, after */
// Searching, viewing a recipe, and saving it to favourites.

describe('Recipes', () => {
  // A unique word so the search only finds the recipe created by this run.
  const marker = `cyrecipe${Date.now()}`
  const title = `Coriander soup ${marker}`
  let account
  let recipe

  before(() => {
    cy.apiRegister('Recipe Cook').then(created => { account = created })
    cy.apiCreateRecipe(title).then(created => { recipe = created })
  })

  after(() => {
    if (!account || !recipe) return
    cy.apiLogin(account)
    cy.apiDeleteRecipe(recipe.id)
  })

  it('finds the recipe by search and shows its details', () => {
    cy.intercept({ method: 'GET', pathname: '/api/recipes', query: { q: marker } }).as('search')
    cy.visit('/')
    cy.get('input[aria-label="Search recipes"]').type(marker)
    cy.wait('@search')

    cy.get('.recipe-card').should('have.length', 1).and('contain', title).click()
    cy.location('pathname').should('eq', `/recipes/${recipe.id}`)

    cy.contains('h1', title).should('be.visible')
    cy.contains('by Recipe Cook').should('be.visible')
    cy.contains('.stat-boxes', '15 mins')
    cy.contains('.ingredients-card li', 'Coriander').should('contain', '1 bunch')
    cy.get('.method-steps li').should('have.length', 2)
    cy.get('.method-steps li').first().should('contain', 'Chop the coriander.')

    cy.contains('a', 'Back to recipes').click()
    cy.location('pathname').should('eq', '/')
  })

  it('tells the user when nothing matches the search', () => {
    cy.visit('/')
    const nothing = `nomatch${Date.now()}`
    cy.get('input[aria-label="Search recipes"]').type(nothing)
    cy.contains(`No recipes match "${nothing}".`).should('be.visible')
  })

  it('a guest must log in to save, then can save and unsave the recipe', () => {
    cy.visit(`/recipes/${recipe.id}`)
    cy.contains('a', 'Log in to save this recipe').click()
    cy.location('pathname').should('eq', '/login')

    // After logging in the user is sent back to the recipe.
    cy.loginThroughForm(account)
    cy.location('pathname').should('eq', `/recipes/${recipe.id}`)

    cy.contains('button', /^Add to favourites$/).click()
    cy.contains('button', 'Remove from favourites').should('be.visible')

    // Saved state is stored on the server, so it survives a reload.
    cy.reload()
    cy.contains('button', 'Remove from favourites').should('be.visible')

    // It appears under both lists on the profile page.
    cy.get('header a[aria-label="My profile"]').click()
    cy.get('section[aria-labelledby="saved-heading"]').should('contain', title)
    cy.get('section[aria-labelledby="mine-heading"]').should('contain', title)

    // Unsaving removes it from the saved list.
    cy.visit(`/recipes/${recipe.id}`)
    cy.contains('button', 'Remove from favourites').click()
    cy.contains('button', /^Add to favourites$/).should('be.visible')
    cy.get('header a[aria-label="My profile"]').click()
    cy.get('section[aria-labelledby="saved-heading"]').should('contain', 'No recipes yet.')
  })
})
