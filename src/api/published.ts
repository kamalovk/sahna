// События, опубликованные с этого устройства. Мок: лежат в хранилище.
import { storage } from '../platform/storage'
import type { EventDetails } from './types'

const KEY = 'sahna.events'

// Нечитаемое содержимое не перезаписываем: новые события тогда идут во второй ключ.
const SPARE_KEY = `${KEY}.spare`

/** null — в ключе лежит что-то нечитаемое. */
function readStored(key: string): unknown[] | null {
  try {
    const value: unknown = JSON.parse(storage.get(key) ?? '[]')
    return Array.isArray(value) ? value : null
  } catch {
    return null
  }
}

export type PublishedEvent = Omit<EventDetails, 'city' | 'address'>

const isPositive = (value: unknown) => Number.isInteger(value) && (value as number) > 0
const optionalText = (value: unknown) => (typeof value === 'string' ? value : undefined)

/** Битые необязательные поля отбрасываются, а само событие остаётся. */
function clean(event: PublishedEvent): PublishedEvent {
  const doorsAt = optionalText(event.doorsAt)
  const poster = optionalText(event.poster)
  return {
    ...event,
    genre: optionalText(event.genre),
    description: optionalText(event.description),
    ticketType: optionalText(event.ticketType),
    doorsAt: doorsAt && !Number.isNaN(Date.parse(doorsAt)) ? doorsAt : undefined,
    poster: poster?.startsWith('data:image/') ? poster : undefined,
    ageLimit: Number.isInteger(event.ageLimit) ? event.ageLimit : undefined,
  }
}

function isPublished(value: unknown): value is PublishedEvent {
  if (typeof value !== 'object' || value === null) return false
  const event = value as Record<string, unknown>
  return (
    typeof event.id === 'string' &&
    typeof event.title === 'string' &&
    typeof event.venueName === 'string' &&
    typeof event.startsAt === 'string' &&
    !Number.isNaN(Date.parse(event.startsAt)) &&
    isPositive(event.priceFrom) &&
    isPositive(event.quantity) &&
    Array.isArray(event.categories) &&
    ['rings', 'triangle', 'circles'].includes(event.art as string)
  )
}

export const getPublishedEvents = (): PublishedEvent[] =>
  [KEY, SPARE_KEY]
    .flatMap((key) => readStored(key) ?? [])
    .filter(isPublished)
    .map(clean)

/** false — записать не удалось, событие не опубликовано. */
export function addPublishedEvent(event: PublishedEvent): boolean {
  const key = readStored(KEY) ? KEY : SPARE_KEY
  return storage.set(key, JSON.stringify([...(readStored(key) ?? []), event]))
}
