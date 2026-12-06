/// <reference types="vite-plugin-pwa/client" />
import { registerSW } from 'virtual:pwa-register'
import { offerUpdate } from './updates'

export function registerServiceWorker() {
  let accepted = false
  const update = registerSW({
    immediate: true,
    onNeedRefresh() {
      offerUpdate(() => {
        accepted = true
        void update()
      })
    },
    // Версию могли принять в другой вкладке: эту без согласия не перезагружаем.
    onNeedReload() {
      if (accepted) window.location.reload()
      else offerUpdate(() => window.location.reload())
    },
    onRegisteredSW(_url, registration) {
      // Установленное приложение не закрывают неделями: проверяем при возвращении в него.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') registration?.update().catch(() => {})
      })
    },
  })
}
