export const EVENT_TYPES = ['party', 'concert', 'standup', 'other'] as const
export const CATEGORIES = ['music', 'clubs', 'standup', 'theatre'] as const
export const PAYMENT_METHODS = ['kaspi', 'card', 'apple_pay'] as const

export type EventType = (typeof EVENT_TYPES)[number]
export type Category = (typeof CATEGORIES)[number]
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]
export type EventStatus = 'draft' | 'published'
// transferred есть в модели SPEC, передача билета пока не реализована.
export type TicketStatus = 'active' | 'listed_for_return' | 'returned' | 'transferred' | 'used'

export interface User {
  id: number
  phone: string
  locale: 'ru' | 'kk'
  theme: 'system' | 'light' | 'dark'
  city: string
}

/** Все даты — миллисекунды Unix. */
export interface EventFields {
  title: string
  type: EventType
  category: Category | null
  genre: string | null
  poster: string | null
  startsAt: number
  doorsAt: number | null
  venueName: string
  address: string | null
  ageLimit: number | null
  description: string
}

export interface EventRecord extends EventFields {
  id: number
  organizerUserId: number
  status: EventStatus
}

export interface TicketTypeFields {
  name: string
  price: number
  quantity: number
  perPersonLimit: number | null
  refundAtFaceValue: boolean
}

export interface TicketType extends TicketTypeFields {
  id: number
  eventId: number
}

export interface Ticket {
  id: number
  orderId: number
  eventId: number
  ticketTypeId: number
  typeName: string
  ownerId: number
  status: TicketStatus
  price: number
  secret: string
  refundAtFaceValue: boolean
}
