// Есть ли новая версия приложения. Сообщает об этом serviceWorker.ts.
import { useSyncExternalStore } from 'react'

let apply: (() => void) | null = null
const listeners = new Set<() => void>()

/** null — предлагать нечего. */
export function offerUpdate(next: (() => void) | null) {
  apply = next
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const useUpdate = () => useSyncExternalStore(subscribe, () => apply)
