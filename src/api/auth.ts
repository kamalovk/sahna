// Вход по SMS. Мок: ничего не отправляется, подходит любой код из 6 цифр.
// Вход не обязателен: афиша и покупка работают без него.
import { storage } from '../platform/storage'

export const CODE_LENGTH = 6
export const RESEND_SECONDS = 60

const SESSION_KEY = 'sahna.session'
const PENDING_KEY = 'sahna.login'

/** phone — 10 цифр после +7. */
export type PendingCode = { phone: string; sentAt: number }

export const isPhone = (phone: string) => /^7\d{9}$/.test(phone)

// Память на случай, когда хранилище недоступно.
const memory = new Map<string, string | null>()

function read(key: string) {
  return memory.has(key) ? memory.get(key)! : storage.get(key)
}

function write(key: string, value: string | null) {
  if (value === null) {
    storage.remove(key)
    memory.delete(key)
  } else if (storage.set(key, value)) memory.delete(key)
  else memory.set(key, value)
}

/** Номер вошедшего или null. */
export function getSessionPhone(): string | null {
  const phone = read(SESSION_KEY)
  return phone && isPhone(phone) ? phone : null
}

export function getPendingCode(): PendingCode | null {
  try {
    const value = JSON.parse(read(PENDING_KEY) ?? 'null') as PendingCode | null
    return value && isPhone(value.phone) && Number.isFinite(value.sentAt) ? value : null
  } catch {
    return null
  }
}

export function requestCode(phone: string): PendingCode {
  const pending = { phone, sentAt: Date.now() }
  write(PENDING_KEY, JSON.stringify(pending))
  return pending
}

/** false — код не подошёл. */
export function confirmCode(code: string): boolean {
  const pending = getPendingCode()
  if (!pending || !new RegExp(`^\\d{${CODE_LENGTH}}$`).test(code)) return false
  write(SESSION_KEY, pending.phone)
  write(PENDING_KEY, null)
  return true
}

export function signOut() {
  write(SESSION_KEY, null)
  write(PENDING_KEY, null)
}
