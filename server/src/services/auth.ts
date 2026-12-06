import { createHash, randomBytes, randomInt } from 'node:crypto'
import type { Store } from '../db/store.ts'
import { ApiError, badRequest } from '../errors.ts'

export const CODE_TTL_MS = 5 * 60_000
export const CODE_ATTEMPTS = 5
export const RESEND_PAUSE_MS = 60_000
export const CODES_PER_HOUR = 5
const HOUR_MS = 3_600_000
const SESSION_TTL_MS = 30 * 24 * HOUR_MS

export type SendCode = (phone: string, code: string) => Promise<void>

export const sha256 = (text: string) => createHash('sha256').update(text).digest('hex')

/** Принимает +7XXXXXXXXXX, пробелы, скобки и дефисы допускаются. */
export function normalizePhone(value: unknown): string {
  const phone = typeof value === 'string' ? value.replace(/[\s()-]/g, '') : ''
  if (!/^\+7\d{10}$/.test(phone)) throw badRequest('phone: номер в формате +7XXXXXXXXXX')
  return phone
}

export async function requestCode(store: Store, sendCode: SendCode, phone: string, now: number) {
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
  const requestId = randomBytes(24).toString('base64url')
  await store.tx(async (repo) => {
    const sends = await repo.recentSmsSends(phone, now - HOUR_MS)
    const last = sends[0]
    if (last !== undefined && now - last < RESEND_PAUSE_MS) {
      const wait = Math.ceil((last + RESEND_PAUSE_MS - now) / 1000)
      throw new ApiError(429, 'resend_too_soon', `Повторная отправка через ${wait} с`)
    }
    if (sends.length >= CODES_PER_HOUR) {
      throw new ApiError(429, 'too_many_codes', 'Слишком много кодов, попробуйте позже')
    }
    await repo.addSmsCode({
      requestId, phone, codeHash: sha256(code), expiresAt: now + CODE_TTL_MS, attempts: 0, sentAt: now,
    })
  })
  // Отправка после commit, чтобы медленный провайдер не держал транзакцию.
  try {
    await sendCode(phone, code)
  } catch (error) {
    // Не отправили — пауза и часовой счётчик не расходуются.
    await store.tx((repo) => repo.deleteSmsCode(requestId))
    throw error
  }
  return { requestId, resendAfterSeconds: RESEND_PAUSE_MS / 1000, expiresInSeconds: CODE_TTL_MS / 1000 }
}

export async function verifyCode(store: Store, phone: string, requestId: string, code: string, now: number) {
  // Неудачная попытка должна сохраниться, поэтому ошибка бросается после транзакции.
  const result = await store.tx(async (repo) => {
    const sent = await repo.getSmsCode(requestId)
    if (!sent || sent.phone !== phone || sent.expiresAt <= now) {
      return new ApiError(401, 'code_expired', 'Код недействителен, запросите новый')
    }
    if (sent.attempts >= CODE_ATTEMPTS) return new ApiError(429, 'too_many_attempts', 'Попытки кончились, запросите новый код')
    if (sha256(code) !== sent.codeHash) {
      await repo.updateSmsCode({ ...sent, attempts: sent.attempts + 1 })
      return new ApiError(401, 'wrong_code', 'Неверный код')
    }
    await repo.updateSmsCode({ ...sent, expiresAt: 0 })
    const user = await repo.findOrCreateUser(phone)
    const token = randomBytes(32).toString('base64url')
    await repo.createSession(sha256(token), user.id, now + SESSION_TTL_MS)
    return { token, user }
  })
  if (result instanceof ApiError) throw result
  return result
}
