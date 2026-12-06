import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Базовый путь задаётся переменной BASE_PATH (например, /sahna/), по умолчанию корень.
const trimmed = (process.env.BASE_PATH ?? '').replace(/^\/+|\/+$/g, '')
const base = trimmed ? `/${trimmed}/` : '/'

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      // Новая версия ждёт, пока пользователь сам не нажмёт «Обновить».
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        id: base,
        name: 'Sahna',
        short_name: 'Sahna',
        lang: 'ru',
        display: 'standalone',
        start_url: base,
        scope: base,
        // В манифесте один цвет (светлый); тему на лету меняет meta theme-color.
        theme_color: '#F5F4F0',
        background_color: '#F5F4F0',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,png,svg}'],
        // Греческий и вьетнамский наборы Inter приложению не нужны.
        globIgnores: ['**/inter-{greek,vietnamese}*'],
        navigateFallback: 'index.html',
      },
    }),
  ],
})
