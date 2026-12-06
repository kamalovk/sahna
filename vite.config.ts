import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// vite-plugin-pwa установлен; манифест и офлайн настраиваются отдельной задачей.
export default defineConfig({
  plugins: [react()],
})
