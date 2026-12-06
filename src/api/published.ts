// События, опубликованные с этого устройства. Мок: лежат в хранилище.
import { storage } from '../platform/storage'
import type { EventDetails } from './types'

const KEY = 'sahna.events'

function readStored(): unknown[] {
  try {
    const value: unknown = JSON.parse(storage.get(KEY) ?? '[]')
    return Array.isArray(value) ? value : []
  } catch {
    return []
  }
}

export type PublishedEvent = Omit<EventDetails, 'city' | 'address'>

function isPublished(value: unknown): value is PublishedEvent {
  if (typeof value !== 'object' || value === null) return false
  const event = value as Record<string, unknown>
  return (
    typeof event.id === 'string' &&
    typeof event.title === 'string' &&
    typeof event.venueName === 'string' &&
    typeof event.startsAt === 'string' &&
    !Number.isNaN(Date.parse(event.startsAt)) &&
    Number.isInteger(event.priceFrom) &&
    Number.isInteger(event.quantity) &&
    Array.isArray(event.categories) &&
    ['rings', 'triangle', 'circles'].includes(event.art as string)
  )
}

export const getPublishedEvents = (): PublishedEvent[] => readStored().filter(isPublished)

/** false — записать не удалось, событие не опубликовано. */
export const addPublishedEvent = (event: PublishedEvent): boolean =>
  storage.set(KEY, JSON.stringify([...readStored(), event]))
