// Единственная точка доступа экранов к данным афиши. Сейчас моки, потом запросы к API.
import { mockAddress, mockCity, mockEventDetails, mockEvents } from './mocks'
import { getPublishedEvents } from './published'
import type { EventDetails, EventSummary } from './types'

export type { Category, EventDetails, EventSummary } from './types'

export const currentCity = mockCity

export async function getEvents(): Promise<EventSummary[]> {
  return [...mockEvents, ...getPublishedEvents()]
}

/** null — такого события нет. */
export async function getEvent(id: string): Promise<EventDetails | null> {
  const published = getPublishedEvents().find((event) => event.id === id)
  if (published) return { ...published, city: mockCity, address: '' }
  const summary = mockEvents.find((event) => event.id === id)
  if (!summary) return null
  return { ...summary, city: mockCity, address: mockAddress, ...mockEventDetails[id] }
}
