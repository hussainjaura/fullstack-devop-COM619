import { defineConfig } from 'cypress'

// End-to-end tests run against the full stack.
// Default: the Docker app (`docker compose up` → http://localhost:8080).
// Against Vite instead: set CYPRESS_BASE_URL=http://localhost:5173
export default defineConfig({
  e2e: {
    baseUrl: 'http://localhost:8080',
    specPattern: 'cypress/e2e/**/*.cy.js',
    supportFile: 'cypress/support/e2e.js',
    defaultCommandTimeout: 8000,
    video: false,
  },
})
