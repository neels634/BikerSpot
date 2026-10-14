import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // MapLibre's worker is an ES module (src/planner/ui/RoadMap.tsx bundles it with ?worker&url).
  worker: { format: 'es' },
})
