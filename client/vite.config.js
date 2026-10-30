import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  test: {
    include: ['src/**/*.{test,spec}.{js,jsx,ts,tsx}'],
    // this pretends as browser for React
    environment: 'jsdom',           
    // use describe/it/expect without importing them:   
    globals: true,                  
     // what this does is that it runs before every test file:
    //  best approach for Continuous Integration:
    setupFiles: './src/setupTests.js',
  },
  server: {
    host: 'localhost', port: 5173, strictPort: true,
    // Preserve Origin so the backend can enforce APP_URL.
    proxy: { '/api': { target: 'http://localhost:3000' } },
  },
  preview: {
    host: 'localhost', port: 5173, strictPort: true,
    proxy: { '/api': { target: 'http://localhost:3000' } },
  },
})
