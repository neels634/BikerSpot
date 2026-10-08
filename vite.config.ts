import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // In development the browser calls same-origin /api/*, which Vite forwards to the NestJS backend.
    // Keeps cookies first-party and avoids CORS in dev. Nothing calls /api yet; it's wired for later phases.
    proxy: { '/api': { target: 'http://localhost:3000', changeOrigin: false } },
  },
})
