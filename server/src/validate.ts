import { badRequest } from './errors.ts'

export type Body = Record<string, unknown>

export function object(value: unknown, field = 'body'): Body {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw badRequest(`${field}: ожидается объект`)
  return value as Body
}

export function string(value: unknown, field: string, max = 200): string {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) {
    throw badRequest(`${field}: строка от 1 до ${max} символов`)
  }
  return value.trim()
}

export function integer(value: unknown, field: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw badRequest(`${field}: целое число от ${min} до ${max}`)
  }
  return value
}

export function oneOf<const T extends string>(value: unknown, field: string, options: readonly T[]): T {
  if (!options.includes(value as T)) throw badRequest(`${field}: одно из ${options.join(', ')}`)
  return value as T
}

export function boolean(value: unknown, field: string, fallback: boolean): boolean {
  if (value === undefined) return fallback
  if (typeof value !== 'boolean') throw badRequest(`${field}: true или false`)
  return value
}

export function optional<T>(value: unknown, parse: (value: unknown) => T): T | null {
  return value === undefined || value === null || value === '' ? null : parse(value)
}

/** ISO 8601 с обязательным часовым поясом, например 2026-12-19T21:00:00+05:00. */
export function date(value: unknown, field: string): number {
  const text = string(value, field, 40)
  const time = Date.parse(text)
  const parts = text.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/)
  if (!parts || Number.isNaN(time)) throw badRequest(`${field}: дата ISO 8601 с часовым поясом`)
  // Date.parse молча переносит 30 февраля на март и 24:00 на следующий день.
  const [year, month, day, hours] = parts.slice(1).map(Number) as [number, number, number, number]
  const calendar = new Date(Date.UTC(year, month - 1, day))
  if (calendar.getUTCMonth() !== month - 1 || calendar.getUTCDate() !== day || hours > 23) {
    throw badRequest(`${field}: такой даты не существует`)
  }
  return time
}

export function id(value: unknown): number {
  // Number() сам по себе принял бы true, [5], "1e3" и " 5 ".
  const n = typeof value === 'number' || (typeof value === 'string' && /^\d+$/.test(value)) ? Number(value) : NaN
  if (!Number.isSafeInteger(n) || n < 1) throw badRequest('id: положительное целое число')
  return n
}
