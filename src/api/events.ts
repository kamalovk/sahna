// Единственная точка доступа экранов к данным афиши. Сейчас моки, потом запросы к API.
import { mockAddress, mockCity, mockEventDetails, mockEvents } from './mocks'
import type { EventDetails, EventSummary } from './types'

export type { Category, EventDetails, EventSummary } from './types'

export const currentCity = mockCity

export async function getEvents(): Promise<EventSummary[]> {
  return mockEvents
}

/** null — такого события нет. */
export async function getEvent(id: string): Promise<EventDetails | null> {
  const summary = mockEvents.find((event) => event.id === id)
  if (!summary) return null
  return { ...summary, city: mockCity, address: mockAddress, ...mockEventDetails[id] }
}
