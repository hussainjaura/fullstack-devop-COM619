import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  test: {
    // this pretends as browser for React
    environment: 'jsdom',           
    // use describe/it/expect without importing them:   
    globals: true,                  
     // what this does is that it runs before every test file:
    //  best approach for Continuous Integration:
    setupFiles: './src/setupTests.js',
  },
})