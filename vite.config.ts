import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// GitHub Pages 프로젝트 사이트 경로: https://<아이디>.github.io/lolplants/
export default defineConfig({
  base: '/lolplants/',
  plugins: [react()],
})
