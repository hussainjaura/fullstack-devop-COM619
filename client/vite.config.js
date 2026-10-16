import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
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
