// Установка приложения на устройство.
import { useSyncExternalStore } from 'react'

/** prompt — есть системный диалог (Android, Chromium); ios — только инструкция; null — не предлагать. */
export type InstallWay = 'prompt' | 'ios' | null

type PromptEvent = Event & { prompt(): Promise<unknown> }

let deferred: PromptEvent | null = null
let installed = false
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((listener) => listener())

/** Вызывать при старте: событие приходит один раз и может опередить экран профиля. */
export function initInstall() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferred = event as PromptEvent
    installed = false
    notify()
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    installed = true
    notify()
  })
}

const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches === true ||
  (navigator as { standalone?: boolean }).standalone === true

// iPadOS представляется как Mac, но с сенсорным экраном.
const isIos = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

function way(): InstallWay {
  if (installed || isStandalone()) return null
  if (deferred) return 'prompt'
  return isIos() ? 'ios' : null
}

export async function promptInstall() {
  const event = deferred
  if (!event) return
  // Диалог по одному событию показывается только раз.
  deferred = null
  try {
    await event.prompt()
  } finally {
    notify()
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const useInstallWay = () => useSyncExternalStore(subscribe, way)
