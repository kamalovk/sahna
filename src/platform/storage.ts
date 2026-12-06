/** Простое хранилище «ключ — значение». Ошибки (приватный режим, запрет) не пробрасываются. */
export const storage = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  },
  /** false — записать не удалось. */
  set(key: string, value: string): boolean {
    try {
      localStorage.setItem(key, value)
      return true
    } catch {
      // Недоступно: значение живёт до перезагрузки.
      return false
    }
  },
  remove(key: string) {
    try {
      localStorage.removeItem(key)
    } catch {
      // См. выше.
    }
  },
}
