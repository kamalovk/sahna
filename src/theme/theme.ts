import { useCallback, useSyncExternalStore } from 'react'
import { onSystemThemeChange, setSystemBarColor } from '../platform/appearance'
import { storage } from '../platform/storage'

export type ThemePreference = 'system' | 'light' | 'dark'

// Тот же ключ читает inline-скрипт в index.html: он работает до загрузки
// бандла и поэтому не может пользоваться src/platform/.
const STORAGE_KEY = 'sahna.theme'
const listeners = new Set<() => void>()

function readPreference(): ThemePreference {
  const value = document.documentElement.dataset.theme
  return value === 'light' || value === 'dark' ? value : 'system'
}

function syncThemeColor() {
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()
  if (bg) setSystemBarColor(bg)
}

export function setThemePreference(preference: ThemePreference) {
  const root = document.documentElement
  if (preference === 'system') delete root.dataset.theme
  else root.dataset.theme = preference

  if (preference === 'system') storage.remove(STORAGE_KEY)
  else storage.set(STORAGE_KEY, preference)

  syncThemeColor()
  listeners.forEach((listener) => listener())
}

export function initTheme() {
  syncThemeColor()
  onSystemThemeChange(syncThemeColor)
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useTheme() {
  const preference = useSyncExternalStore(subscribe, readPreference)
  const setPreference = useCallback(setThemePreference, [])
  return [preference, setPreference] as const
}
