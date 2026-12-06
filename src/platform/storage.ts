/** Простое хранилище «ключ — значение». Ошибки (приватный режим, запрет) не пробрасываются. */
export const storage = {
  set(key: string, value: string) {
    try {
      localStorage.setItem(key, value)
    } catch {
      // Недоступно: значение живёт до перезагрузки.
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
